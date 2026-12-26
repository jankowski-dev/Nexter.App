import { NotFoundException } from '@nestjs/common';
import { and, eq, lte } from 'drizzle-orm';
import {
  swapEvents,
  swapOrderCloseGroups,
  swapOrders,
  type Database,
  type SwapOrder,
} from '@nexter/db';
import type { SwapChainCode, SwapOrderDetail, SwapOrderSummary } from '@nexter/contracts';
import { AuditService } from '../../../shared/audit/audit.service';
import { TradeIntentService } from '../../accounting/trade-intent.service';
import { tokenFor } from './shared';

export class SwapOrderAccess {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly intents: TradeIntentService,
  ) {}

  intentAudit(orderId: string) {
    return this.intents.audit(
      this.intents.create({ channel: 'onchain', kind: 'swap', intentId: orderId }),
    );
  }

  async requireOrder(userId: string, orderId: string): Promise<SwapOrder> {
    const [order] = await this.db
      .select()
      .from(swapOrders)
      .where(and(eq(swapOrders.id, orderId), eq(swapOrders.userId, userId)))
      .limit(1);

    if (!order) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Swap order not found' });
    }

    return order;
  }

  async expireIfNeeded(order: SwapOrder): Promise<boolean> {
    if (order.status !== 'QUOTED' || order.quoteExpiresAt.getTime() > Date.now()) return false;

    const expired = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'EXPIRED', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.status, 'QUOTED'),
            lte(swapOrders.quoteExpiresAt, new Date()),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return false;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'expired',
        payload: { quoteExpiresAt: order.quoteExpiresAt.toISOString() },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_expired',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: 'QUOTED' },
          after: { status: 'EXPIRED' },
        },
        { executor: tx, strict: true },
      );

      return true;
    });

    if (expired) order.status = 'EXPIRED';
    return expired;
  }

  async detail(userId: string, orderId: string, warnings: string[]): Promise<SwapOrderDetail> {
    const order = await this.requireOrder(userId, orderId);
    await this.expireIfNeeded(order);
    const events = await this.db
      .select()
      .from(swapEvents)
      .where(eq(swapEvents.orderId, orderId))
      .orderBy(swapEvents.createdAt);
    const closeGroups = await this.db
      .select({ tradeGroupId: swapOrderCloseGroups.tradeGroupId })
      .from(swapOrderCloseGroups)
      .where(eq(swapOrderCloseGroups.orderId, orderId));

    return {
      ...this.summary(order),
      routerAddress: order.routerAddress,
      calldata: order.calldata,
      transactionValue: order.transactionValue,
      gasEstimate: order.gasEstimate,
      closeGroupIds: closeGroups
        .map((row) => row.tradeGroupId)
        .filter((id): id is string => Boolean(id)),
      errors: [...order.errors, ...warnings],
      events: events.map((event) => ({
        id: event.id,
        type: event.type,
        payload: event.payload,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  summary(order: SwapOrder): SwapOrderSummary {
    const routeSummary = order.routeSummary as Record<string, unknown>;
    const routeValue = (value: unknown): string | null =>
      typeof value === 'string'
        ? value
        : typeof value === 'number' && Number.isFinite(value)
          ? String(value)
          : null;

    return {
      id: order.id,
      chain: order.chain as SwapChainCode,
      walletAddress: order.walletAddress,
      accountId: order.accountId,
      tokenIn: tokenFor(order.tokenIn, order.chain, order.tokenInSymbol),
      tokenOut: tokenFor(order.tokenOut, order.chain, order.tokenOutSymbol),
      amountIn: order.amountIn,
      amountOut: order.amountOut,
      executedAmountIn: order.executedAmountIn,
      executedAmountOut: order.executedAmountOut,
      amountInUsd: order.amountInUsd ?? routeValue(routeSummary.amountInUsd),
      amountOutUsd: routeValue(routeSummary.amountOutUsd),
      minOut: order.minOut,
      slippageBps: order.slippageBps,
      priceImpactBps: order.priceImpactBps,
      gasUsd: order.gasUsd,
      routeId: order.routeId,
      status: order.status,
      reconciliationState: order.reconciliationState,
      reconciliationCheckedAt: order.reconciliationCheckedAt?.toISOString() ?? null,
      reconciliationError: order.reconciliationError,
      matchedBy: order.matchedBy,
      quoteExpiresAt: order.quoteExpiresAt.toISOString(),
      builtAt: order.builtAt?.toISOString() ?? null,
      builtBlockNumber: order.builtBlockNumber,
      deadline: order.deadline,
      submittedAt: order.submittedAt?.toISOString() ?? null,
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      confirmations: order.confirmations,
      txHash: order.txHash,
      blockNumber: order.blockNumber,
      networkFeeWei: order.networkFeeWei,
      networkFeeUsd: order.networkFeeUsd,
      accountingTransactionId: order.accountingTransactionId,
      tradeGroupId: order.tradeGroupId,
      stopLossPct: order.stopLossPct,
      takeProfitPct: order.takeProfitPct,
      createdAt: order.createdAt.toISOString(),
    };
  }
}
