import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import {
  lots,
  swapEvents,
  swapOrderCloseGroups,
  swapOrders,
  tradeGroups,
  type Database,
  type DbExecutor,
  type SwapOrder,
} from '@nexter/db';
import type { SwapChainCode, SwapToken } from '@nexter/contracts';
import { AuditService } from '../../../shared/audit/audit.service';
import { Decimal, decimal } from '../../../shared/money/decimal';
import { AssetsService } from '../../accounting/assets.service';
import { getSwapToken, isCashEquivalentSymbol } from '../token-registry';
import type { SwapMeta } from './shared';

export class SwapCloseGroups {
  constructor(
    private readonly db: Database,
    private readonly assets: AssetsService,
    private readonly audit: AuditService,
  ) {}

  private async cancelUnsignedCloseOrders(
    executor: DbExecutor,
    userId: string,
    activeCloses: Array<{ orderId: string; tradeGroupId: string | null }>,
    meta: SwapMeta,
  ): Promise<void> {
    const staleBefore = new Date(Date.now() - 5_000);
    const unsignedStatuses = ['QUOTED', 'BUILT', 'APPROVAL_REQUIRED', 'READY'] as const;
    const orderIds = [...new Set(activeCloses.map((row) => row.orderId))];

    for (const orderId of orderIds) {
      const [order] = await executor
        .select({ id: swapOrders.id, status: swapOrders.status })
        .from(swapOrders)
        .where(
          and(
            eq(swapOrders.id, orderId),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, [...unsignedStatuses]),
            isNull(swapOrders.txHash),
            lt(swapOrders.updatedAt, staleBefore),
          ),
        )
        .limit(1);

      if (!order) continue;

      const [cancelled] = await executor
        .update(swapOrders)
        .set({ status: 'CANCELLED', cancelledAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, [...unsignedStatuses]),
            isNull(swapOrders.txHash),
            lt(swapOrders.updatedAt, staleBefore),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!cancelled) continue;

      await executor.insert(swapEvents).values({
        orderId: order.id,
        type: 'cancelled',
        payload: { reason: 'superseded', previousStatus: order.status },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_superseded',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status: 'CANCELLED', reason: 'superseded' },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor, strict: true },
      );
    }
  }

  // Lots are intentionally not reserved while the order is unsigned: a concurrent manual
  // sale can still change the group, and build/accounting fail closed if the remaining
  // amount is no longer sufficient. See ADR 0028 for the residual.
  async validateCloseGroups(
    userId: string,
    chain: SwapChainCode,
    tokenIn: SwapToken,
    tokenOut: SwapToken,
    closeGroupIds: string[],
    amountIn: string,
    options: {
      executor?: DbExecutor;
      enforceTotal?: boolean;
      excludeOrderId?: string;
      supersede?: SwapMeta;
    } = {},
  ): Promise<{ assetId: string; rows: Array<{ id: string; remaining: string }> }> {
    const executor = options.executor ?? this.db;
    const enforceTotal = options.enforceTotal ?? true;

    if (!isCashEquivalentSymbol(tokenOut.symbol)) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_OUTPUT_NOT_CASH',
        message: 'Closing a position requires a cash-equivalent output asset',
      });
    }

    const asset = await this.assets.findForSwapToken(chain, tokenIn, executor);

    if (!asset || asset.isCashEquivalent) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_ASSET_INVALID',
        message: 'Closing a position requires a non-cash input asset',
      });
    }

    const rows = await executor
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

    if (rows.length !== closeGroupIds.length) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_GROUP_NOT_FOUND',
        message: 'One or more close groups were not found',
        details: { closeGroupIds },
      });
    }

    // Preserve the caller's selection order so multi-group closes and audit/detail
    // output stay deterministic across database query plans.
    const orderIndex = new Map(closeGroupIds.map((id, index) => [id, index]));
    rows.sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));

    const now = new Date();
    const nowSeconds = Math.floor(Date.now() / 1000);
    const activeStatusCondition = or(
      eq(swapOrders.status, 'SUBMITTED'),
      eq(swapOrders.status, 'PENDING'),
      and(eq(swapOrders.status, 'CONFIRMED'), isNull(swapOrders.accountingTransactionId)),
      and(eq(swapOrders.status, 'QUOTED'), gt(swapOrders.quoteExpiresAt, now)),
      and(
        inArray(swapOrders.status, ['BUILT', 'APPROVAL_REQUIRED', 'READY', 'AWAITING_SIGNATURE']),
        gt(swapOrders.deadline, nowSeconds),
      ),
    );
    const activeConditions = [
      eq(swapOrders.userId, userId),
      inArray(swapOrderCloseGroups.tradeGroupId, closeGroupIds),
    ];

    if (activeStatusCondition) activeConditions.push(activeStatusCondition);

    if (options.excludeOrderId) activeConditions.push(ne(swapOrders.id, options.excludeOrderId));

    let activeCloses = await executor
      .select({
        orderId: swapOrders.id,
        tradeGroupId: swapOrderCloseGroups.tradeGroupId,
      })
      .from(swapOrderCloseGroups)
      .innerJoin(swapOrders, eq(swapOrderCloseGroups.orderId, swapOrders.id))
      .where(and(...activeConditions));

    let total = new Decimal(0);

    for (const row of rows) {
      if (row.assetId !== asset.id) {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_ASSET_MISMATCH',
          message: 'Close group asset does not match the swap input asset',
          details: { tradeGroupId: row.id },
        });
      }

      if (row.status === 'closed') {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_CLOSED',
          message: 'A selected close group is already closed',
          details: { tradeGroupId: row.id },
        });
      }

      const remaining = decimal(row.remaining);

      if (remaining.lte(0)) {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_CLOSED',
          message: 'A selected close group has no remaining amount',
          details: { tradeGroupId: row.id },
        });
      }

      total = total.plus(remaining);
    }

    if (enforceTotal && total.lt(decimal(amountIn))) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_AMOUNT_MISMATCH',
        message: 'Swap amount exceeds the remaining amount of the selected close group',
        details: {
          closeGroupIds,
          amountIn: decimal(amountIn).toFixed(tokenIn.decimals),
          closeTotal: total.toFixed(tokenIn.decimals),
        },
      });
    }

    if (activeCloses.length > 0 && options.supersede) {
      await this.cancelUnsignedCloseOrders(executor, userId, activeCloses, options.supersede);
      activeCloses = await executor
        .select({
          orderId: swapOrders.id,
          tradeGroupId: swapOrderCloseGroups.tradeGroupId,
        })
        .from(swapOrderCloseGroups)
        .innerJoin(swapOrders, eq(swapOrderCloseGroups.orderId, swapOrders.id))
        .where(and(...activeConditions));
    }

    if (activeCloses.length > 0) {
      throw new ConflictException({
        code: 'SWAP_CLOSE_GROUP_BUSY',
        message: 'One or more close groups already have an active close order',
        details: { orderIds: [...new Set(activeCloses.map((row) => row.orderId))] },
      });
    }

    return {
      assetId: asset.id,
      rows: rows.map((row) => ({ id: row.id, remaining: row.remaining })),
    };
  }

  async assertCloseGroupsUnchanged(order: SwapOrder): Promise<void> {
    const stored = await this.db
      .select()
      .from(swapOrderCloseGroups)
      .where(eq(swapOrderCloseGroups.orderId, order.id));

    if (stored.length === 0) return;

    if (stored.some((row) => !row.tradeGroupId)) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_GROUP_NOT_FOUND',
        message: 'A selected close group no longer exists',
      });
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);

    if (!tokenIn || !tokenOut) {
      throw new BadRequestException({
        code: 'SWAP_TOKEN_NOT_ALLOWED',
        message: 'Stored token is not in the current registry',
      });
    }

    const current = await this.validateCloseGroups(
      order.userId,
      order.chain as SwapChainCode,
      tokenIn,
      tokenOut,
      stored.map((row) => row.tradeGroupId as string),
      order.amountIn,
      { executor: this.db, enforceTotal: false, excludeOrderId: order.id },
    );
    const remainingById = new Map(current.rows.map((row) => [row.id, row.remaining]));

    for (const row of stored) {
      const remaining = remainingById.get(row.tradeGroupId as string);

      if (!remaining || decimal(remaining).lt(decimal(row.expectedAmount))) {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_CHANGED',
          message: 'A selected close group changed after the quote; request a new quote',
          details: { tradeGroupId: row.tradeGroupId },
        });
      }
    }
  }
}
