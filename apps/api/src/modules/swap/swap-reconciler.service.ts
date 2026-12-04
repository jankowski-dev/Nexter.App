import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notInArray,
  or,
} from 'drizzle-orm';
import {
  indexedTransactions,
  indexedTransfers,
  swapEvents,
  swapOrders,
  type Database,
  type SwapOrder,
  type SwapReconciliationState,
} from '@nexter/db';
import type { Pool, PoolClient } from 'pg';
import { AuditService } from '../../shared/audit/audit.service';
import { confirmationsForChain, env } from '../../shared/config/env';
import { DB, DB_POOL } from '../../shared/db/db.module';
import { NotificationsService } from '../notifications/notifications.service';
import { WatchedAddressesService } from '../reconciliation/watched-addresses.service';
import { EvmRpcService } from './evm-rpc.service';
import { KYBER_ROUTER_ABI } from './kyber-calldata';
import {
  matchNativeOutput,
  matchTokenFlow,
  type MatchEvidence,
  type MatchOrder,
  type SwappedEvent,
} from './swap-match';
import { routerAllowlist } from './swap-allowlists';
import { SwapTrackingService } from './swap-tracking.service';
import { getSwapToken } from './token-registry';

@Injectable()
export class SwapReconcilerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SwapReconcilerService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DB_POOL) private readonly pool: Pool,
    private readonly rpc: EvmRpcService,
    private readonly tracking: SwapTrackingService,
    private readonly watched: WatchedAddressesService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  onApplicationBootstrap(): void {
    if (env.NODE_ENV === 'test' || !env.SWAP_RECONCILER_ENABLED || !this.rpc.configured) return;

    this.timer = setInterval(() => {
      void this.tick();
    }, env.SWAP_RECONCILER_INTERVAL_SECONDS * 1000);
    this.timer.unref();
    this.logger.log(
      `Swap reconciler started (${env.SWAP_RECONCILER_INTERVAL_SECONDS}s interval, dryRun=${env.SWAP_RECONCILER_DRY_RUN})`,
    );
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running || !env.SWAP_RECONCILER_ENABLED) return;
    this.running = true;
    let client: PoolClient | null = null;
    let locked = false;
    let destroyConnection = false;

    try {
      client = await this.pool.connect();
      const lease = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock(hashtext($1)::bigint) as locked',
        ['nexter:swap-reconciler'],
      );
      locked = lease.rows[0]?.locked === true;
      if (!locked) return;

      const orders = await this.candidates();
      for (const order of orders) {
        await this.processOrder(order);
      }
      await this.checkReorgs();
    } catch (error) {
      this.logger.warn(
        `Swap reconciler tick failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      if (client) {
        if (locked) {
          try {
            await client.query('select pg_advisory_unlock(hashtext($1)::bigint)', [
              'nexter:swap-reconciler',
            ]);
          } catch (error) {
            destroyConnection = true;
            this.logger.warn(
              `Swap reconciler advisory unlock failed: ${
                error instanceof Error ? error.message : 'unknown error'
              }`,
            );
          }
        }
        client.release(destroyConnection);
      }
      this.running = false;
    }
  }

  async recheck(orderId: string): Promise<void> {
    const [order] = await this.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);

    if (!order) return;
    await this.processOrder(order);
  }

  private async candidates(): Promise<SwapOrder[]> {
    const now = Date.now();
    const staleBsc = new Date(now - env.SWAP_RECONCILER_STALE_SECONDS_BSC * 1000);
    const staleEth = new Date(now - env.SWAP_RECONCILER_STALE_SECONDS_ETH * 1000);

    return this.db
      .select()
      .from(swapOrders)
      .where(
        and(
          isNull(swapOrders.accountingTransactionId),
          or(
            and(
              inArray(swapOrders.reconciliationState, [
                'PENDING',
                'CHAIN_UNKNOWN',
                'MATCHED',
                'REPAIRING',
              ]),
              or(
                inArray(swapOrders.status, [
                  'AWAITING_SIGNATURE',
                  'CANCELLED',
                  'FAILED',
                  'REPLACED',
                ]),
                and(
                  inArray(swapOrders.status, ['SUBMITTED', 'PENDING']),
                  or(
                    and(eq(swapOrders.chain, 'bsc'), lt(swapOrders.updatedAt, staleBsc)),
                    and(eq(swapOrders.chain, 'ethereum'), lt(swapOrders.updatedAt, staleEth)),
                  ),
                ),
              ),
            ),
            and(
              eq(swapOrders.reconciliationState, 'NOT_FOUND'),
              isNotNull(swapOrders.reconciliationCheckedAt),
              gte(swapOrders.reconciliationCheckedAt, new Date(now - 24 * 60 * 60 * 1000)),
            ),
          ),
        ),
      )
      .orderBy(asc(swapOrders.createdAt))
      .limit(50);
  }

  private async processOrder(order: SwapOrder): Promise<void> {
    if (
      order.reconciliationState === 'LEGACY' ||
      order.reconciliationState === 'MANUALLY_SETTLED'
    ) {
      return;
    }

    if (env.SWAP_RECONCILER_DRY_RUN) {
      this.logger.log(`[dry-run] swap ${order.id} skipped; no state mutation`);
      return;
    }

    const latest = await this.latest(order.chain);

    if (latest === null) {
      await this.setState(order, 'CHAIN_UNKNOWN', 'rpc_unavailable');
      return;
    }

    const coverage = await this.watched.coverage(
      order.userId,
      order.chain,
      order.walletAddress ?? '',
    );

    if (
      !coverage.healthy ||
      coverage.lastIndexedBlock === null ||
      coverage.lastIndexedBlock < latest - 2
    ) {
      await this.setState(order, 'CHAIN_UNKNOWN', 'indexer_not_healthy_or_behind');
      return;
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);

    if (!tokenIn || !tokenOut || !order.walletAddress) {
      await this.setState(order, 'ACTION_REQUIRED', 'token_or_wallet_missing');
      return;
    }

    const builtAt = order.builtAt ?? order.createdAt;
    const fromBlock = order.builtBlockNumber ?? Math.max(0, latest - 1000);

    const transfers = await this.db
      .select()
      .from(indexedTransfers)
      .where(
        and(
          eq(indexedTransfers.chain, order.chain),
          gte(indexedTransfers.blockNumber, fromBlock),
          lte(indexedTransfers.blockNumber, order.blockNumber ?? latest),
          or(
            eq(indexedTransfers.fromAddress, order.walletAddress.toLowerCase()),
            eq(indexedTransfers.toAddress, order.walletAddress.toLowerCase()),
          ),
        ),
      )
      .orderBy(asc(indexedTransfers.blockNumber))
      .limit(500);

    const routers = new Set(routerAllowlist(order.chain).map((item) => item.toLowerCase()));
    const byTx = new Map<string, typeof transfers>();
    for (const transfer of transfers) {
      const list = byTx.get(transfer.txHash.toLowerCase()) ?? [];
      list.push(transfer);
      byTx.set(transfer.txHash.toLowerCase(), list);
    }

    if (byTx.size > 0) {
      const txRows = await this.db
        .select()
        .from(indexedTransactions)
        .where(
          and(
            eq(indexedTransactions.chain, order.chain),
            inArray(indexedTransactions.txHash, [...byTx.keys()]),
          ),
        );
      const txByHash = new Map(txRows.map((row) => [row.txHash.toLowerCase(), row]));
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
        builtAt,
        deadline: order.deadline,
      };
      const matches: MatchEvidence[] = [];
      let sawCandidate = false;
      let reverted = false;

      for (const [txHash, txTransfers] of byTx) {
        const indexedTx = txByHash.get(txHash);
        if (!indexedTx) continue;

        if (indexedTx.toAddress && routers.has(indexedTx.toAddress.toLowerCase())) {
          sawCandidate = true;
          if (indexedTx.status === false) reverted = true;
        }

        const tx = {
          txHash,
          fromAddress: indexedTx.fromAddress,
          toAddress: indexedTx.toAddress,
          blockNumber: indexedTx.blockNumber,
          value: indexedTx.value,
        };
        let evidence = matchTokenFlow(matchOrder, txTransfers, tx);

        if (!evidence && tokenOut.native) {
          const receipt = await this.rpc.getTransactionReceipt(order.chain, txHash);
          const swapped = receipt ? await this.decodeSwapped(order, txHash, receipt) : null;
          if (swapped) evidence = matchNativeOutput(matchOrder, swapped.event, swapped);
        }

        if (!evidence) continue;

        if (!indexedTx.toAddress || !routers.has(indexedTx.toAddress.toLowerCase())) {
          if (await this.setState(order, 'ACTION_REQUIRED', 'unknown_router')) {
            await this.notify(
              order,
              'swap.action_required',
              'Транзакция отправлена через неизвестный роутер',
            );
          }
          return;
        }

        matches.push(evidence);
      }

      if (matches.length === 0 && reverted) {
        if (await this.setState(order, 'FAILED', 'SWAP_ONCHAIN_REVERTED')) {
          await this.notify(
            order,
            'swap.failed',
            'Транзакция отклонена сетью; средства не списаны',
          );
        }
        return;
      }

      if (matches.length === 0 && sawCandidate) {
        if (await this.setState(order, 'ACTION_REQUIRED', 'unmatched_onchain_transaction')) {
          await this.notify(
            order,
            'swap.action_required',
            'Найдена транзакция, но поток токенов не совпал',
          );
        }
        return;
      }

      if (matches.length > 1) {
        if (await this.setState(order, 'ACTION_REQUIRED', 'ambiguous_transaction')) {
          await this.notify(
            order,
            'swap.action_required',
            'Найдено несколько подходящих транзакций',
          );
        }
        return;
      }

      if (matches.length === 1) {
        if (env.SWAP_RECONCILER_DRY_RUN) {
          this.logger.log(
            `[dry-run] swap ${order.id} matched ${matches[0].txHash} (${matches[0].matchType})`,
          );
          return;
        }

        const matchedReceipt = await this.rpc.getTransactionReceipt(order.chain, matches[0].txHash);
        const latestBlock = await this.latest(order.chain);

        if (
          !matchedReceipt ||
          latestBlock === null ||
          latestBlock - matchedReceipt.blockNumber + 1 < confirmationsForChain(order.chain)
        ) {
          await this.setState(order, 'MATCHED', 'awaiting_confirmations');
          return;
        }

        const confirmed = await this.tracking.confirmFromEvidence(order.id, matches[0]);

        if (confirmed) {
          const [latestOrder] = await this.db
            .select({
              accountingTransactionId: swapOrders.accountingTransactionId,
            })
            .from(swapOrders)
            .where(eq(swapOrders.id, order.id))
            .limit(1);

          if (latestOrder?.accountingTransactionId) {
            await this.notify(order, 'swap.accounted', 'Сделка учтена', matches[0].txHash);
          }
          return;
        }

        await this.setState(order, 'ACTION_REQUIRED', 'match_could_not_be_confirmed');
        return;
      }
    }

    if (byTx.size === 0) {
      const candidateTxs = await this.db
        .select()
        .from(indexedTransactions)
        .where(
          and(
            eq(indexedTransactions.chain, order.chain),
            gte(indexedTransactions.blockNumber, fromBlock),
            lte(indexedTransactions.blockNumber, order.blockNumber ?? latest),
            or(
              eq(indexedTransactions.fromAddress, order.walletAddress.toLowerCase()),
              eq(indexedTransactions.toAddress, order.walletAddress.toLowerCase()),
            ),
          ),
        )
        .limit(20);
      const routerTxs = candidateTxs.filter(
        (tx) => tx.toAddress && routers.has(tx.toAddress.toLowerCase()),
      );

      if (routerTxs.some((tx) => tx.status === false)) {
        if (await this.setState(order, 'FAILED', 'SWAP_ONCHAIN_REVERTED')) {
          await this.notify(
            order,
            'swap.failed',
            'Транзакция отклонена сетью; средства не списаны',
          );
        }
        return;
      }

      if (routerTxs.length > 0) {
        if (await this.setState(order, 'ACTION_REQUIRED', 'unmatched_onchain_transaction')) {
          await this.notify(
            order,
            'swap.action_required',
            'Найдена транзакция, но поток токенов не совпал',
          );
        }
        return;
      }
    }

    if (order.reconciliationState === 'NOT_FOUND') {
      return;
    }

    const [pendingNonce, latestNonce] = await Promise.all([
      this.rpc.getTransactionCount(order.chain, order.walletAddress, 'pending'),
      this.rpc.getTransactionCount(order.chain, order.walletAddress, 'latest'),
    ]);

    if (pendingNonce !== null && latestNonce !== null && pendingNonce > latestNonce) {
      await this.setState(order, 'CHAIN_UNKNOWN', 'wallet_has_pending_transaction');
      return;
    }

    const notFoundSeconds =
      order.chain === 'ethereum'
        ? env.SWAP_RECONCILER_NOT_FOUND_SECONDS_ETH
        : env.SWAP_RECONCILER_NOT_FOUND_SECONDS_BSC;

    if (Date.now() - builtAt.getTime() < notFoundSeconds * 1000) {
      await this.setState(order, 'PENDING', 'searching');
      return;
    }

    if (await this.setState(order, 'NOT_FOUND', 'no_matching_transaction')) {
      await this.notify(order, 'swap.not_found', 'Транзакция не найдена; средства не списаны');
    }
  }

  private async decodeSwapped(
    order: SwapOrder,
    txHash: string,
    receipt: {
      blockNumber: number;
      logs: Array<{ address: string; topics: string[]; data: string }>;
    },
  ): Promise<{ event: SwappedEvent; txHash: string; blockNumber: number } | null> {
    const { decodeEventLog } = await import('viem');
    const routers = new Set(routerAllowlist(order.chain).map((item) => item.toLowerCase()));
    let found: { event: SwappedEvent; txHash: string; blockNumber: number } | null = null;

    for (const log of receipt.logs) {
      if (!routers.has(log.address.toLowerCase())) continue;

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

        found = {
          event: {
            sender: args.sender,
            srcToken: args.srcToken,
            dstToken: args.dstToken,
            dstReceiver: args.dstReceiver,
            spentAmount: args.spentAmount.toString(),
            returnAmount: args.returnAmount.toString(),
          },
          txHash,
          blockNumber: receipt.blockNumber,
        };
      } catch {
        continue;
      }
    }

    return found;
  }

  private async latest(chain: string): Promise<number | null> {
    return this.rpc.getBlockNumber(chain);
  }

  private async setState(
    order: SwapOrder,
    state: SwapReconciliationState,
    error: string,
    allowAccounted = false,
  ): Promise<boolean> {
    if (order.reconciliationState === state && order.reconciliationError === error) return false;

    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({
          reconciliationState: state,
          reconciliationCheckedAt: new Date(),
          reconciliationError: error,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            allowAccounted ? undefined : isNull(swapOrders.accountingTransactionId),
            allowAccounted
              ? undefined
              : notInArray(swapOrders.reconciliationState, ['DONE', 'MANUALLY_SETTLED', 'LEGACY']),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return false;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'reconciliation',
        payload: { state, error, source: 'intent_reconciler' },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.reconciliation_state',
          entityType: 'swap_order',
          entityId: order.id,
          before: {
            reconciliationState: order.reconciliationState,
            error: order.reconciliationError,
          },
          after: { reconciliationState: state, error },
        },
        { executor: tx, strict: true },
      );
      return true;
    });
  }

  private async notify(
    order: SwapOrder,
    type: string,
    title: string,
    txHash?: string,
  ): Promise<void> {
    await this.notifications.createOnce({
      userId: order.userId,
      type,
      title,
      body: `${order.tokenInSymbol} → ${order.tokenOutSymbol}`,
      href: '/portfolio#orders',
      payload: {
        key: `${order.id}:${type}`,
        orderId: order.id,
        txHash: txHash ?? null,
      },
    });
  }

  private async checkReorgs(): Promise<void> {
    if (env.SWAP_RECONCILER_DRY_RUN) return;

    const orders = await this.db
      .select()
      .from(swapOrders)
      .where(
        and(
          eq(swapOrders.status, 'CONFIRMED'),
          isNotNull(swapOrders.accountingTransactionId),
          isNotNull(swapOrders.txHash),
          isNotNull(swapOrders.blockNumber),
          gte(swapOrders.updatedAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
        ),
      )
      .orderBy(asc(swapOrders.updatedAt))
      .limit(20);

    for (const order of orders) {
      const [indexed] = await this.db
        .select()
        .from(indexedTransactions)
        .where(
          and(
            eq(indexedTransactions.chain, order.chain),
            eq(indexedTransactions.txHash, order.txHash as string),
          ),
        )
        .limit(1);

      if (!indexed?.blockHash || order.blockNumber === null) continue;

      const current = await this.rpc.getBlock(order.chain, order.blockNumber);

      if (!current || current.hash.toLowerCase() === indexed.blockHash.toLowerCase()) continue;

      if (await this.setState(order, 'ACTION_REQUIRED', 'reorg_after_accounting', true)) {
        await this.notify(
          order,
          'swap.action_required',
          'Сделка исполнена, но учёт требует проверки',
          order.txHash ?? undefined,
        );
      }
    }
  }
}
