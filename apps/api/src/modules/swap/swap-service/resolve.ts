import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  indexedTransactions,
  indexedTransfers,
  swapEvents,
  swapOrders,
  transactions,
  type Database,
} from '@nexter/db';
import type { SwapResolveRequest } from '@nexter/contracts';
import type { AuthContext } from '../../auth/auth.types';
import { AuditService } from '../../../shared/audit/audit.service';
import { routerAllowlist } from '../swap-allowlists';
import { matchTokenFlow, type MatchOrder } from '../swap-match';
import type { SwapTrackingService } from '../swap-tracking.service';
import { getSwapToken } from '../token-registry';
import type { SwapOrderAccess } from './order-access';
import type { SwapMeta } from './shared';

export class SwapResolveOperations {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly tracking: SwapTrackingService,
    private readonly orderAccess: SwapOrderAccess,
  ) {}

  async resolve(
    auth: AuthContext,
    orderId: string,
    input: SwapResolveRequest,
    meta: SwapMeta,
  ): Promise<void> {
    const order = await this.orderAccess.requireOrder(auth.user.id, orderId);

    if (order.reconciliationState !== 'ACTION_REQUIRED') {
      throw new ConflictException({
        code: 'SWAP_RESOLVE_STATE_INVALID',
        message: 'Swap order is not awaiting review',
      });
    }

    if (input.action === 'reject') {
      await this.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`accounting:${auth.user.id}`})::bigint)`,
        );
        const [updated] = await tx
          .update(swapOrders)
          .set({
            status: 'FAILED',
            reconciliationState: 'FAILED',
            reconciliationError: 'rejected_by_owner',
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(swapOrders.id, order.id),
              eq(swapOrders.userId, auth.user.id),
              isNull(swapOrders.accountingTransactionId),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!updated) {
          throw new ConflictException({
            code: 'SWAP_RESOLVE_ACCOUNTED',
            message: 'Swap is already accounted and cannot be rejected',
          });
        }

        await tx.insert(swapEvents).values({
          orderId: order.id,
          type: 'reconciliation_resolved',
          payload: { action: 'reject', reason: 'rejected_by_owner' },
        });

        await this.audit.log(
          {
            userId: auth.user.id,
            action: 'swap.order_resolved',
            entityType: 'swap_order',
            entityId: order.id,
            before: { reconciliationState: order.reconciliationState },
            after: { reconciliationState: 'FAILED', action: 'reject' },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
      return;
    }

    if (input.action === 'manual') {
      const [manual] = await this.db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, input.transactionId), eq(transactions.userId, auth.user.id)))
        .limit(1);

      if (!manual) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Transaction not found' });
      }

      await this.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`accounting:${auth.user.id}`})::bigint)`,
        );
        const [updated] = await tx
          .update(swapOrders)
          .set({
            status: 'CONFIRMED',
            accountingTransactionId: manual.id,
            manualTransactionId: manual.id,
            manuallySettledAt: new Date(),
            tradeGroupId: manual.tradeGroupId,
            reconciliationState: 'MANUALLY_SETTLED',
            reconciliationError: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(swapOrders.id, order.id),
              eq(swapOrders.userId, auth.user.id),
              isNull(swapOrders.accountingTransactionId),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!updated) {
          throw new ConflictException({
            code: 'SWAP_RESOLVE_ACCOUNTED',
            message: 'Swap is already accounted and cannot be linked manually',
          });
        }

        await tx.insert(swapEvents).values({
          orderId: order.id,
          type: 'reconciliation_resolved',
          payload: { action: 'manual', transactionId: manual.id },
        });

        await this.audit.log(
          {
            userId: auth.user.id,
            action: 'swap.order_resolved',
            entityType: 'swap_order',
            entityId: order.id,
            before: { reconciliationState: order.reconciliationState },
            after: { reconciliationState: 'MANUALLY_SETTLED', transactionId: manual.id },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
      return;
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);

    if (!tokenIn || !tokenOut || !order.walletAddress) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_INVALID',
        message: 'Order data missing',
      });
    }

    if (tokenOut.native) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_UNSUPPORTED',
        message: 'Native-output review is not available; use manual settlement',
      });
    }

    const [indexedTx] = await this.db
      .select()
      .from(indexedTransactions)
      .where(
        and(
          eq(indexedTransactions.chain, order.chain),
          eq(indexedTransactions.txHash, input.txHash.toLowerCase()),
        ),
      )
      .limit(1);

    if (!indexedTx) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_TX_NOT_INDEXED',
        message: 'Candidate transaction is not indexed yet',
      });
    }

    const routers = new Set(routerAllowlist(order.chain).map((item) => item.toLowerCase()));

    if (!indexedTx.toAddress || !routers.has(indexedTx.toAddress.toLowerCase())) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_UNKNOWN_ROUTER',
        message: 'Candidate transaction is not from an allowed router',
      });
    }

    const transfers = await this.db
      .select()
      .from(indexedTransfers)
      .where(eq(indexedTransfers.txHash, input.txHash.toLowerCase()));

    const matchOrder: MatchOrder = {
      id: order.id,
      chain: order.chain,
      walletAddress: order.walletAddress,
      tokenInAddress: tokenIn.address,
      tokenOutAddress: tokenOut.address,
      tokenInDecimals: tokenIn.decimals,
      tokenOutDecimals: tokenOut.decimals,
      amountIn: order.amountIn,
      minOut: order.minOut,
      builtAt: order.builtAt ?? order.createdAt,
      deadline: order.deadline,
    };
    const evidence = matchTokenFlow(matchOrder, transfers, {
      txHash: indexedTx.txHash,
      fromAddress: indexedTx.fromAddress,
      toAddress: indexedTx.toAddress,
      blockNumber: indexedTx.blockNumber,
      value: indexedTx.value,
    });

    if (!evidence) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_MISMATCH',
        message: 'Candidate transaction does not match the order flow',
      });
    }

    const confirmed = await this.tracking.confirmFromEvidence(order.id, evidence);

    if (!confirmed) {
      throw new ConflictException({
        code: 'SWAP_RESOLVE_NOT_CONFIRMED',
        message: 'Candidate transaction is not confirmed yet',
      });
    }

    await this.audit.log(
      {
        userId: auth.user.id,
        action: 'swap.order_resolved',
        entityType: 'swap_order',
        entityId: order.id,
        before: { reconciliationState: order.reconciliationState },
        after: { reconciliationState: 'CONFIRMED', txHash: evidence.txHash, action: 'confirm' },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { strict: true },
    );
  }
}
