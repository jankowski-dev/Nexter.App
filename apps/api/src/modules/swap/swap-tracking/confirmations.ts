import type { Logger } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import {
  swapEvents,
  swapOrderEvidence,
  swapOrders,
  type Database,
  type SwapOrder,
} from '@nexter/db';
import type { AuditService } from '../../../shared/audit/audit.service';
import { confirmationsForChain } from '../../../shared/config/env';
import { decimal, usdString } from '../../../shared/money/decimal';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { EvmRpcService, RpcReceipt, RpcTransaction } from '../evm-rpc.service';
import { KYBER_ROUTER_ABI } from '../kyber-calldata';
import type { MatchEvidence } from '../swap-match';
import { getSwapToken } from '../token-registry';
import type { SwapReorgOperations } from './reorg';
import { ACTIVE_STATUSES, fromBaseUnits, toBaseUnits, withoutTrackingAnomalies } from './shared';

export class SwapConfirmationsOperations {
  constructor(
    private readonly db: Database,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly logger: Logger,
    private readonly reorg: SwapReorgOperations,
    private readonly accountConfirmed: (orderId: string) => Promise<void>,
  ) {}

  verifyTransaction(order: SwapOrder, tx: RpcTransaction, expectedHash: string): string | null {
    if (!order.walletAddress || !order.routerAddress || !order.calldata) {
      return 'missing_order_data';
    }

    if (tx.hash.toLowerCase() !== expectedHash.toLowerCase()) {
      return 'hash_mismatch';
    }

    if (tx.from.toLowerCase() !== order.walletAddress.toLowerCase()) {
      return 'sender_mismatch';
    }

    if (!tx.to || tx.to.toLowerCase() !== order.routerAddress.toLowerCase()) {
      return 'router_mismatch';
    }

    if (tx.input.toLowerCase() !== order.calldata.toLowerCase()) {
      return 'calldata_mismatch';
    }

    try {
      if (BigInt(tx.value || '0x0') !== BigInt(order.transactionValue ?? '0')) {
        return 'value_mismatch';
      }
    } catch {
      return 'value_mismatch';
    }

    return null;
  }

  async setPending(
    order: SwapOrder,
    tx: RpcTransaction,
    confirmations: number,
    latestBlock: number,
    receipt?: RpcReceipt,
  ): Promise<void> {
    const status = 'PENDING' as const;

    if (order.status === status && order.confirmations === confirmations) {
      return;
    }

    await this.db.transaction(async (dbtx) => {
      const [row] = await dbtx
        .update(swapOrders)
        .set({
          status,
          nonce: tx.nonce ?? order.nonce,
          blockNumber: receipt?.blockNumber ?? tx.blockNumber ?? order.blockNumber,
          confirmations,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            eq(swapOrders.status, order.status),
            eq(swapOrders.txHash, order.txHash as string),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'pending',
        payload: {
          txHash: order.txHash,
          blockNumber: receipt?.blockNumber ?? tx.blockNumber,
          confirmations,
          latestBlock,
        },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_pending',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status, confirmations, blockNumber: receipt?.blockNumber ?? tx.blockNumber },
        },
        { executor: dbtx, strict: true },
      );
    });
  }

  async confirm(
    order: SwapOrder,
    tx: RpcTransaction,
    receipt: RpcReceipt,
    confirmations: number,
  ): Promise<void> {
    const { feeWei, feeUsd } = this.networkFee(order, receipt);
    const confirmedAt = new Date();
    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);
    const swapped =
      tokenIn && tokenOut ? await this.swappedAmounts(receipt, order, tokenIn, tokenOut) : null;
    const executedAmountIn =
      swapped && tokenIn ? fromBaseUnits(swapped.spentAmount, tokenIn.decimals) : null;
    const executedAmountOut =
      swapped && tokenOut ? fromBaseUnits(swapped.returnAmount, tokenOut.decimals) : null;

    const row = await this.db.transaction(async (dbtx) => {
      const [updated] = await dbtx
        .update(swapOrders)
        .set({
          status: 'CONFIRMED',
          nonce: tx.nonce ?? order.nonce,
          blockNumber: receipt.blockNumber,
          confirmations,
          confirmedAt,
          executedAmountIn,
          executedAmountOut,
          networkFeeWei: feeWei,
          networkFeeUsd: feeUsd,
          errors: withoutTrackingAnomalies(order.errors),
          reconciliationState: 'ACCOUNTING',
          matchedBy: 'wallet',
          updatedAt: confirmedAt,
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            eq(swapOrders.status, order.status),
            eq(swapOrders.txHash, order.txHash as string),
          ),
        )
        .returning();

      if (!updated) return null;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'confirmed',
        payload: {
          txHash: order.txHash,
          blockNumber: receipt.blockNumber,
          confirmations,
          executedAmountIn,
          executedAmountOut,
          networkFeeWei: feeWei,
          networkFeeUsd: feeUsd,
        },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_confirmed',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: {
            status: 'CONFIRMED',
            blockNumber: receipt.blockNumber,
            confirmations,
            executedAmountIn,
            executedAmountOut,
            networkFeeWei: feeWei,
            networkFeeUsd: feeUsd,
          },
        },
        { executor: dbtx, strict: true },
      );

      return updated;
    });

    if (!row) return;

    await this.reorg.safeAccount(row);
  }

  private async swappedAmounts(
    receipt: RpcReceipt,
    order: SwapOrder,
    tokenIn: { address: string; decimals: number },
    tokenOut: { address: string; decimals: number },
  ): Promise<{ spentAmount: string; returnAmount: string } | null> {
    if (!order.routerAddress || !order.walletAddress) return null;

    const wallet = order.walletAddress.toLowerCase();
    const expectedIn = toBaseUnits(order.amountIn, tokenIn.decimals);
    const minOut = toBaseUnits(order.minOut, tokenOut.decimals);
    const { decodeEventLog } = await import('viem');
    let found: { spentAmount: string; returnAmount: string } | null = null;

    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== order.routerAddress.toLowerCase()) continue;

      try {
        const decoded = decodeEventLog({
          abi: KYBER_ROUTER_ABI,
          data: log.data as `0x${string}`,
          topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
        });

        if (decoded.eventName !== 'Swapped') continue;
        const args = decoded.args as unknown as {
          sender: string;
          srcToken: string;
          dstToken: string;
          dstReceiver: string;
          spentAmount: bigint;
          returnAmount: bigint;
        };

        if (args.sender.toLowerCase() !== wallet) continue;
        if (args.srcToken.toLowerCase() !== tokenIn.address.toLowerCase()) continue;
        if (args.dstToken.toLowerCase() !== tokenOut.address.toLowerCase()) continue;
        if (args.dstReceiver.toLowerCase() !== wallet) continue;
        if (args.spentAmount !== expectedIn) continue;
        if (args.returnAmount < minOut) continue;

        // Keep the last matching event; nested router calls can emit earlier ones.
        found = {
          spentAmount: args.spentAmount.toString(),
          returnAmount: args.returnAmount.toString(),
        };
      } catch {
        continue;
      }
    }

    return found;
  }

  private networkFee(
    order: SwapOrder,
    receipt: RpcReceipt,
  ): { feeWei: string; feeUsd: string | null } {
    let gasUsed: bigint;

    try {
      gasUsed = BigInt(receipt.gasUsed);
    } catch {
      return { feeWei: '0', feeUsd: null };
    }

    if (gasUsed <= 0n || !receipt.effectiveGasPrice) {
      return { feeWei: '0', feeUsd: null };
    }

    let gasPrice: bigint;

    try {
      gasPrice = BigInt(receipt.effectiveGasPrice);
    } catch {
      return { feeWei: '0', feeUsd: null };
    }

    const feeWei = gasUsed * gasPrice;

    if (feeWei <= 0n) return { feeWei: '0', feeUsd: null };

    if (!order.gasUsd || !order.gasEstimate) {
      return { feeWei: feeWei.toString(), feeUsd: null };
    }

    try {
      const estimate = BigInt(order.gasEstimate);

      if (estimate <= 0n) {
        return { feeWei: feeWei.toString(), feeUsd: null };
      }

      const usd = decimal(order.gasUsd).mul(gasUsed.toString()).div(estimate.toString());

      return {
        feeWei: feeWei.toString(),
        feeUsd: usd.gt(0) ? usdString(usd) : null,
      };
    } catch {
      return { feeWei: feeWei.toString(), feeUsd: null };
    }
  }

  async mark(
    order: SwapOrder,
    status: 'FAILED' | 'REPLACED' | 'DROPPED',
    payload: Record<string, unknown>,
    expectedTxHash: string | null = order.txHash,
  ): Promise<boolean> {
    const marked = await this.db.transaction(async (dbtx) => {
      const conditions = [
        eq(swapOrders.id, order.id),
        eq(swapOrders.userId, order.userId),
        inArray(swapOrders.status, [...ACTIVE_STATUSES]),
        isNull(swapOrders.accountingTransactionId),
      ];

      if (expectedTxHash) conditions.push(eq(swapOrders.txHash, expectedTxHash));

      const reason = typeof payload.reason === 'string' ? payload.reason : 'transaction_failed';
      const [row] = await dbtx
        .update(swapOrders)
        .set({
          status,
          confirmations: 0,
          errors: withoutTrackingAnomalies(order.errors),
          ...(status === 'FAILED'
            ? {
                reconciliationState: 'FAILED',
                reconciliationError: reason,
                reconciliationCheckedAt: new Date(),
              }
            : { blockNumber: null }),
          updatedAt: new Date(),
        })
        .where(and(...conditions))
        .returning({ id: swapOrders.id });

      if (!row) return false;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: status.toLowerCase(),
        payload,
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: `swap.order_${status.toLowerCase()}`,
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status, ...payload },
        },
        { executor: dbtx, strict: true },
      );

      return true;
    });

    if (!marked || status !== 'FAILED') return marked;

    const reason = typeof payload.reason === 'string' ? payload.reason : 'transaction_failed';
    const reverted = reason === 'receipt_failed';
    try {
      await this.notifications.createOnce({
        userId: order.userId,
        type: 'swap.failed',
        title: reverted ? 'Обмен не исполнен' : 'Обмен не учтён',
        body: reverted
          ? `${order.tokenInSymbol} → ${order.tokenOutSymbol}. Сеть отклонила транзакцию; средства не списаны.`
          : `${order.tokenInSymbol} → ${order.tokenOutSymbol}. Проверьте историю кошелька перед повтором.`,
        href: '/trading',
        payload: {
          key: `${order.id}:swap.failed`,
          orderId: order.id,
          txHash: order.txHash ?? null,
          reason,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Swap ${order.id} failed notification was not created: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }

    return true;
  }

  async confirmFromEvidence(orderId: string, evidence: MatchEvidence): Promise<SwapOrder | null> {
    const [order] = await this.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);

    if (!order || order.accountingTransactionId) return null;

    const allowedStatuses = [
      'AWAITING_SIGNATURE',
      'CANCELLED',
      'FAILED',
      'REPLACED',
      'SUBMITTED',
      'PENDING',
    ] as const;

    if (!allowedStatuses.includes(order.status as (typeof allowedStatuses)[number])) return null;

    const latest = await this.rpc.getBlockNumber(order.chain);
    const receipt = await this.rpc.getTransactionReceipt(order.chain, evidence.txHash);

    if (latest === null || !receipt || !receipt.status) return null;

    const confirmations = Math.max(0, latest - receipt.blockNumber + 1);

    if (confirmations < confirmationsForChain(order.chain)) return null;

    const block = await this.rpc.getBlock(order.chain, receipt.blockNumber);
    const confirmedAt = block ? new Date(block.timestamp * 1000) : new Date();
    const { feeWei, feeUsd } = this.networkFee(order, receipt);
    const fee = feeWei !== '0' && feeUsd ? { networkFeeWei: feeWei, networkFeeUsd: feeUsd } : {};

    let updated: SwapOrder | null = null;

    try {
      updated = await this.db.transaction(async (dbtx) => {
        const [row] = await dbtx
          .update(swapOrders)
          .set({
            status: 'CONFIRMED',
            txHash: evidence.txHash.toLowerCase(),
            blockNumber: receipt.blockNumber,
            confirmations,
            confirmedAt,
            executedAmountIn: evidence.executedAmountIn,
            executedAmountOut: evidence.executedAmountOut,
            ...fee,
            errors: [],
            reconciliationState: 'ACCOUNTING',
            reconciliationCheckedAt: new Date(),
            matchedBy: 'watcher',
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(swapOrders.id, order.id),
              eq(swapOrders.userId, order.userId),
              isNull(swapOrders.accountingTransactionId),
              inArray(swapOrders.status, [...allowedStatuses]),
            ),
          )
          .returning();

        if (!row) return null;

        await dbtx
          .insert(swapOrderEvidence)
          .values({
            orderId: order.id,
            txHash: evidence.txHash.toLowerCase(),
            transferIds: evidence.transferIds,
            matchType: evidence.matchType,
            confidence: '100.00',
          })
          .onConflictDoNothing({
            target: [swapOrderEvidence.orderId, swapOrderEvidence.txHash],
          });

        await dbtx.insert(swapEvents).values({
          orderId: order.id,
          type: 'confirmed',
          payload: {
            txHash: evidence.txHash,
            blockNumber: receipt.blockNumber,
            confirmations,
            executedAmountIn: evidence.executedAmountIn,
            executedAmountOut: evidence.executedAmountOut,
            networkFeeWei: fee.networkFeeWei ?? null,
            networkFeeUsd: fee.networkFeeUsd ?? null,
            source: 'intent_reconciler',
            matchType: evidence.matchType,
          },
        });

        await this.audit.log(
          {
            userId: order.userId,
            action: 'swap.order_reconciled',
            entityType: 'swap_order',
            entityId: order.id,
            before: { status: order.status, txHash: order.txHash },
            after: {
              status: 'CONFIRMED',
              txHash: evidence.txHash,
              blockNumber: receipt.blockNumber,
              executedAmountIn: evidence.executedAmountIn,
              executedAmountOut: evidence.executedAmountOut,
              source: 'intent_reconciler',
            },
          },
          { executor: dbtx, strict: true },
        );

        return row;
      });
    } catch (error) {
      this.logger.warn(
        `Swap ${order.id} evidence confirmation failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      return null;
    }

    if (!updated) return null;

    await this.accountConfirmed(updated.id);
    return updated;
  }
}
