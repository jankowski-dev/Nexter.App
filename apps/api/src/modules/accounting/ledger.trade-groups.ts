import { BadRequestException, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  assets,
  lotConsumptions,
  lots,
  tradeGroups,
  type Asset,
  type Database,
  type DbExecutor,
} from '@nexter/db';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import { DUST_WRITE_OFF_MAX_RATIO, DUST_WRITE_OFF_MAX_USD, dustStatus } from './dust-policy';
import type { TradingNotificationsService } from '../notifications/trading-notifications.service';

export function shouldNotifyClosedGroups(replayed: boolean, groupIds: string[]): boolean {
  return !replayed && groupIds.length > 0;
}

export async function createTradeGroup(
  userId: string,
  assetId: string,
  openedAt: Date,
  executor: DbExecutor,
  protection?: { stopLossPct?: number | null; takeProfitPct?: number | null },
): Promise<string> {
  const [group] = await executor
    .insert(tradeGroups)
    .values({
      userId,
      assetId,
      status: 'open',
      openedAt,
      stopLossPct:
        protection?.stopLossPct === null || protection?.stopLossPct === undefined
          ? null
          : String(protection.stopLossPct),
      takeProfitPct:
        protection?.takeProfitPct === null || protection?.takeProfitPct === undefined
          ? null
          : String(protection.takeProfitPct),
    })
    .returning({ id: tradeGroups.id });

  if (!group) {
    throw new Error('Failed to create trade group');
  }

  return group.id;
}

export async function assertSwapCloseGroups(
  userId: string,
  tokenIn: Asset,
  tokenOut: Asset,
  amountIn: Decimal,
  closeGroupIds: string[],
  tx: DbExecutor,
): Promise<void> {
  if (!tokenOut.isCashEquivalent) {
    throw new BadRequestException({
      code: 'SWAP_CLOSE_OUTPUT_NOT_CASH',
      message: 'Closing a position requires a cash-equivalent output asset',
    });
  }

  const closeRows = await tx
    .select({
      id: tradeGroups.id,
      assetId: tradeGroups.assetId,
      status: tradeGroups.status,
      remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
    })
    .from(tradeGroups)
    .leftJoin(lots, eq(lots.tradeGroupId, tradeGroups.id))
    .where(and(eq(tradeGroups.userId, userId), inArray(tradeGroups.id, closeGroupIds)))
    .groupBy(tradeGroups.id, tradeGroups.assetId, tradeGroups.status);

  if (closeRows.length !== closeGroupIds.length) {
    throw new BadRequestException({
      code: 'SWAP_CLOSE_GROUP_NOT_FOUND',
      message: 'One or more close groups were not found',
      details: { closeGroupIds },
    });
  }

  let closeTotal = new Decimal(0);

  for (const group of closeRows) {
    if (group.assetId !== tokenIn.id) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_GROUP_ASSET_MISMATCH',
        message: 'Close group asset does not match the swap input asset',
        details: { tradeGroupId: group.id },
      });
    }

    if (group.status === 'closed') {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_GROUP_CLOSED',
        message: 'A selected close group is already closed',
        details: { tradeGroupId: group.id },
      });
    }

    closeTotal = closeTotal.plus(decimal(group.remaining));
  }

  if (closeTotal.lt(amountIn)) {
    throw new BadRequestException({
      code: 'SWAP_CLOSE_AMOUNT_MISMATCH',
      message: 'Swap amount exceeds the remaining amount of the selected close group',
      details: {
        closeGroupIds,
        amountIn: amountIn.toFixed(tokenIn.decimals),
        closeTotal: closeTotal.toFixed(tokenIn.decimals),
      },
    });
  }
}

export async function resolveWriteoffGroup(
  userId: string,
  asset: Asset,
  tradeGroupId: string,
  executor: DbExecutor,
  allowAboveDust: boolean,
): Promise<{ groupId: string; remaining: Decimal; usd: Decimal }> {
  const [group] = await executor
    .select()
    .from(tradeGroups)
    .where(
      and(
        eq(tradeGroups.id, tradeGroupId),
        eq(tradeGroups.userId, userId),
        eq(tradeGroups.assetId, asset.id),
      ),
    )
    .limit(1);

  if (!group) {
    throw new NotFoundException({
      code: 'TRADE_GROUP_NOT_FOUND',
      message: 'Trade group not found for this asset',
    });
  }
  if (group.status !== 'open' && group.status !== 'partial') {
    throw new BadRequestException({
      code: 'TRADE_GROUP_CLOSED',
      message: 'Only an open or partial trade group can be written off',
    });
  }

  const [totals] = await executor
    .select({
      total: sql<string>`coalesce(sum(${lots.amount}), 0)::text`,
      remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
      remainingCost: sql<string>`coalesce(sum(${lots.remainingCostBasisUsd}), 0)::text`,
    })
    .from(lots)
    .where(eq(lots.tradeGroupId, group.id));

  const total = decimal(totals?.total ?? '0');
  const remaining = decimal(totals?.remaining ?? '0');
  const remainingCost = decimal(totals?.remainingCost ?? '0');

  if (remaining.lte(0) || total.lte(0)) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Trade group has no remaining position to write off',
    });
  }
  if (
    !allowAboveDust &&
    !dustStatus({
      remainingAmount: remaining,
      totalAmount: total,
      remainingCostUsd: remainingCost,
    }).isDust
  ) {
    throw new BadRequestException({
      code: 'TRADE_GROUP_DUST_TOO_LARGE',
      message: 'Remaining position is above the dust write-off threshold',
      details: {
        remainingAmount: remaining.toFixed(18),
        remainingCostBasisUsd: usdString(remainingCost),
        maxUsd: DUST_WRITE_OFF_MAX_USD.toFixed(2),
        maxRatio: DUST_WRITE_OFF_MAX_RATIO.toFixed(4),
      },
    });
  }

  return { groupId: group.id, remaining, usd: remainingCost };
}

export async function notifyClosedGroups(
  db: Database,
  tradingNotifications: TradingNotificationsService,
  userId: string,
  transactionId: string,
  groupIds: string[],
): Promise<void> {
  const rows = await db
    .select({
      id: tradeGroups.id,
      status: tradeGroups.status,
      symbol: assets.symbol,
    })
    .from(tradeGroups)
    .innerJoin(assets, eq(tradeGroups.assetId, assets.id))
    .where(and(eq(tradeGroups.userId, userId), inArray(tradeGroups.id, groupIds)));

  for (const group of rows) {
    if (group.status !== 'closed') continue;
    const [totals] = await db
      .select({
        realizedPnlUsd: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
        costBasisUsd: sql<string>`coalesce(sum(${lotConsumptions.costBasisUsd}), 0)::text`,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .where(
        and(
          eq(lots.tradeGroupId, group.id),
          eq(lotConsumptions.disposalTransactionId, transactionId),
        ),
      );

    await tradingNotifications.manualTradeClosed(userId, {
      groupId: group.id,
      symbol: group.symbol,
      realizedPnlUsd: totals?.realizedPnlUsd ?? '0',
      costBasisUsd: totals?.costBasisUsd ?? '0',
    });
  }
}
