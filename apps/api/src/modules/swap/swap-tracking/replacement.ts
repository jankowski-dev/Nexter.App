import { ConflictException, NotFoundException, type Logger } from '@nestjs/common';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { swapEvents, swapOrders, type Database, type SwapOrder } from '@nexter/db';
import type { AuditService } from '../../../shared/audit/audit.service';
import { env } from '../../../shared/config/env';
import type { EvmRpcService, RpcTransaction } from '../evm-rpc.service';
import { ACTIVE_STATUSES, withoutTrackingAnomalies } from './shared';

export class SwapReplacementOperations {
  constructor(
    private readonly db: Database,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly logger: Logger,
  ) {}

  /**
   * WalletConnect can lose the JSON-RPC response after the wallet broadcast
   * the transaction. Instead of waiting for that response (or trusting a
   * balance change), find the exact transaction by owner, router, calldata and
   * value, then let the normal tracker verify the receipt.
   */
  async recoverOrder(
    userId: string,
    orderId: string,
    meta: { ip?: string; userAgent?: string } = {},
  ): Promise<SwapOrder> {
    const [order] = await this.db
      .select()
      .from(swapOrders)
      .where(and(eq(swapOrders.id, orderId), eq(swapOrders.userId, userId)))
      .limit(1);

    if (!order) {
      throw new NotFoundException({
        code: 'SWAP_ORDER_NOT_FOUND',
        message: 'Swap order not found',
      });
    }

    if ((order.status !== 'AWAITING_SIGNATURE' && order.status !== 'CANCELLED') || order.txHash) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_STATE_INVALID',
        message:
          'Only an awaiting-signature or canceled built order without a hash can be recovered',
      });
    }

    if (!order.walletAddress || !order.routerAddress || !order.calldata) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_BUILD_MISSING',
        message: 'Order has no signed build to match against the chain',
      });
    }

    const builtAt = order.builtAt ?? order.createdAt;
    // Recovery is a short-lived fallback, not a historical indexer. Do not
    // rescan the chain for an ancient order that never left the database.
    if (Date.now() - builtAt.getTime() > 7 * 24 * 60 * 60 * 1000) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_STATE_INVALID',
        message: 'Order is too old for on-chain recovery; paste the hash manually',
      });
    }

    const matches = await this.rpc.findMatchingTransactions({
      chain: order.chain,
      owner: order.walletAddress,
      router: order.routerAddress,
      calldata: order.calldata,
      value: order.transactionValue ?? '0',
      lookbackBlocks: env.SWAP_REPLACEMENT_LOOKBACK_BLOCKS,
      sinceTimestamp: Math.floor(builtAt.getTime() / 1000) - 120,
    });

    if (matches.length === 0) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_NOT_FOUND',
        message: 'No matching on-chain transaction found yet',
      });
    }

    if (matches.length > 1) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_AMBIGUOUS',
        message: 'More than one matching transaction found; paste the hash manually',
        details: { candidates: matches.slice(0, 10).map((item) => item.hash.toLowerCase()) },
      });
    }

    const tx = matches[0];
    if (!this.replacementMatches(order, tx)) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_MISMATCH',
        message: 'The found transaction does not match the order build',
      });
    }

    const adopted = await this.adoptDiscoveredBroadcast(order, tx, meta);
    if (!adopted) {
      throw new ConflictException({
        code: 'SWAP_RECOVERY_STATE_INVALID',
        message: 'Order state changed while recovering the transaction',
      });
    }

    const [updated] = await this.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, order.id))
      .limit(1);

    return updated ?? order;
  }

  private async adoptDiscoveredBroadcast(
    order: SwapOrder,
    tx: RpcTransaction,
    meta: { ip?: string; userAgent?: string },
  ): Promise<boolean> {
    return this.db.transaction(async (dbtx) => {
      const txHash = tx.hash.toLowerCase();
      const [conflict] = await dbtx
        .select({ id: swapOrders.id })
        .from(swapOrders)
        .where(and(eq(swapOrders.txHash, txHash), ne(swapOrders.id, order.id)))
        .limit(1);

      if (conflict) return false;

      const [row] = await dbtx
        .update(swapOrders)
        .set({
          txHash,
          nonce: tx.nonce ?? order.nonce,
          blockNumber: tx.blockNumber ?? order.blockNumber,
          status: 'PENDING',
          confirmations: 0,
          submittedAt: new Date(),
          ...(order.status === 'CANCELLED' ? { cancelledAt: null } : {}),
          errors: withoutTrackingAnomalies(order.errors),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            inArray(swapOrders.status, ['AWAITING_SIGNATURE', 'CANCELLED']),
            isNull(swapOrders.txHash),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return false;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'broadcast_recovered',
        payload: {
          txHash,
          nonce: tx.nonce ?? order.nonce,
          blockNumber: tx.blockNumber ?? null,
          source: 'onchain_match',
        },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_broadcast_recovered',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status, txHash: null },
          after: {
            status: 'PENDING',
            txHash,
            nonce: tx.nonce ?? order.nonce,
            blockNumber: tx.blockNumber ?? null,
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: dbtx, strict: true },
      );

      return true;
    });
  }

  replacementMatches(order: SwapOrder, tx: RpcTransaction): boolean {
    if (!order.walletAddress || !order.routerAddress || !order.calldata) return false;
    if (tx.from.toLowerCase() !== order.walletAddress.toLowerCase()) return false;
    if (!tx.to || tx.to.toLowerCase() !== order.routerAddress.toLowerCase()) return false;
    if (tx.input.toLowerCase() !== order.calldata.toLowerCase()) return false;

    try {
      return BigInt(tx.value || '0x0') === BigInt(order.transactionValue ?? '0');
    } catch {
      return false;
    }
  }

  async adoptReplacement(order: SwapOrder, tx: RpcTransaction): Promise<boolean> {
    return this.db.transaction(async (dbtx) => {
      const [conflict] = await dbtx
        .select({ id: swapOrders.id })
        .from(swapOrders)
        .where(and(eq(swapOrders.txHash, tx.hash.toLowerCase()), ne(swapOrders.id, order.id)))
        .limit(1);

      if (conflict) return false;

      const [row] = await dbtx
        .update(swapOrders)
        .set({
          txHash: tx.hash.toLowerCase(),
          nonce: tx.nonce ?? order.nonce,
          blockNumber: tx.blockNumber ?? order.blockNumber,
          status: 'PENDING',
          confirmations: 0,
          errors: withoutTrackingAnomalies(order.errors),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            eq(swapOrders.txHash, order.txHash as string),
            inArray(swapOrders.status, [...ACTIVE_STATUSES]),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return false;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'replacement_adopted',
        payload: {
          previousTxHash: order.txHash,
          txHash: tx.hash.toLowerCase(),
          nonce: tx.nonce,
          blockNumber: tx.blockNumber,
        },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_replacement_adopted',
          entityType: 'swap_order',
          entityId: order.id,
          after: {
            previousTxHash: order.txHash,
            txHash: tx.hash.toLowerCase(),
            nonce: tx.nonce,
          },
        },
        { executor: dbtx, strict: true },
      );

      return true;
    });
  }

  async recheckAdoptionMiss(order: SwapOrder): Promise<void> {
    const [current] = await this.db
      .select({ status: swapOrders.status, txHash: swapOrders.txHash })
      .from(swapOrders)
      .where(and(eq(swapOrders.id, order.id), eq(swapOrders.userId, order.userId)))
      .limit(1);

    if (!current) return;
    if (current.txHash !== order.txHash || !['SUBMITTED', 'PENDING'].includes(current.status)) {
      return;
    }

    await this.recordTrackingAnomaly(order, 'SWAP_REPLACEMENT_NOT_RECORDED');
  }

  async recordTrackingAnomaly(
    order: SwapOrder,
    code: string,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    const bounded = code.replaceAll(/[^A-Z0-9_]/g, '_').slice(0, 64);
    const exists = order.errors.includes(bounded);

    if (!exists) {
      this.logger.warn(`Swap ${order.id} tracking anomaly: ${bounded}`);
    }

    await this.db.transaction(async (dbtx) => {
      await dbtx
        .update(swapOrders)
        .set({
          errors: exists ? order.errors : [...order.errors, bounded].slice(-20),
          updatedAt: new Date(),
        })
        .where(and(eq(swapOrders.id, order.id), eq(swapOrders.userId, order.userId)));

      if (exists) return;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'tracking_anomaly',
        payload: { code: bounded, ...details },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.tracking_anomaly',
          entityType: 'swap_order',
          entityId: order.id,
          after: { code: bounded, txHash: order.txHash, ...details },
        },
        { executor: dbtx, strict: true },
      );
    });
  }
}
