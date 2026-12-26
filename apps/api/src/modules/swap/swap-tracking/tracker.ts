import type { Logger } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { swapEvents, swapOrders, tokenApprovals, type Database, type SwapOrder } from '@nexter/db';
import type { Pool, PoolClient } from 'pg';
import type { AuditService } from '../../../shared/audit/audit.service';
import { confirmationsForChain, env } from '../../../shared/config/env';
import type { EvmRpcService } from '../evm-rpc.service';
import type { SwapConfirmationsOperations } from './confirmations';
import type { SwapReorgOperations } from './reorg';
import type { SwapReplacementOperations } from './replacement';
import { ACTIVE_STATUSES, TRACKER_LOCK_KEY } from './shared';

export class SwapTrackerOperations {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly db: Database,
    private readonly pool: Pool,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly logger: Logger,
    private readonly replacement: SwapReplacementOperations,
    private readonly confirmations: SwapConfirmationsOperations,
    private readonly reorg: SwapReorgOperations,
  ) {}

  onApplicationBootstrap(): void {
    if (env.NODE_ENV === 'test' || !this.rpc.configured) return;

    this.timer = setInterval(() => {
      void this.tick();
    }, env.SWAP_TRACK_INTERVAL_SECONDS * 1000);
    this.timer.unref();
    this.logger.log(`Swap tracking started (${env.SWAP_TRACK_INTERVAL_SECONDS}s interval)`);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    let client: PoolClient | null = null;
    let locked = false;
    let destroyConnection = false;

    try {
      client = await this.pool.connect();
      const lease = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock($1::bigint) as locked',
        [TRACKER_LOCK_KEY],
      );

      locked = lease.rows[0]?.locked === true;
      if (!locked) return;

      const latestByChain = new Map<string, number | null>();
      const latestFor = async (chain: string): Promise<number | null> => {
        if (!latestByChain.has(chain)) {
          try {
            latestByChain.set(chain, await this.rpc.getBlockNumber(chain));
          } catch (error) {
            this.logger.warn(
              `${chain} tracker RPC failed: ${error instanceof Error ? error.message : 'unknown error'}`,
            );
            latestByChain.set(chain, null);
          }
        }
        return latestByChain.get(chain) ?? null;
      };

      await this.expireStaleOrders();

      const active = await this.db
        .select()
        .from(swapOrders)
        .where(
          and(
            inArray(swapOrders.status, [...ACTIVE_STATUSES]),
            isNotNull(swapOrders.txHash),
            isNotNull(swapOrders.submittedAt),
          ),
        )
        .orderBy(asc(swapOrders.submittedAt))
        .limit(20);

      for (const order of active) {
        const latest = await latestFor(order.chain);
        if (latest === null) continue;
        await this.safeTrack(order, latest);
      }

      const approvals = await this.db
        .select()
        .from(tokenApprovals)
        .where(
          and(
            eq(tokenApprovals.status, 'SUBMITTED'),
            isNotNull(tokenApprovals.txHash),
            isNotNull(tokenApprovals.submittedAt),
          ),
        )
        .orderBy(asc(tokenApprovals.submittedAt))
        .limit(20);

      for (const approval of approvals) {
        const latest = await latestFor(approval.chain);
        if (latest === null) continue;
        await this.safeTrackApproval(approval, latest);
      }

      const confirmed = await this.db
        .select()
        .from(swapOrders)
        .where(
          and(
            eq(swapOrders.status, 'CONFIRMED'),
            isNull(swapOrders.accountingTransactionId),
            notInArray(swapOrders.reconciliationState, [
              'ACTION_REQUIRED',
              'MANUALLY_SETTLED',
              'LEGACY',
            ]),
            isNotNull(swapOrders.confirmedAt),
            or(
              sql`jsonb_array_length(${swapOrders.errors}) = 0`,
              lte(swapOrders.updatedAt, new Date(Date.now() - 60_000)),
            ),
          ),
        )
        .orderBy(sql`jsonb_array_length(${swapOrders.errors}) asc`, asc(swapOrders.updatedAt))
        .limit(20);

      for (const order of confirmed) {
        await this.reorg.safeAccount(order);
      }
    } catch (error) {
      this.logger.error(
        `Swap tracking tick failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      if (client) {
        if (locked) {
          try {
            await client.query('select pg_advisory_unlock($1::bigint)', [TRACKER_LOCK_KEY]);
          } catch (error) {
            destroyConnection = true;
            this.logger.warn(
              `Swap tracker advisory unlock failed: ${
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

  private async expireStaleOrders(): Promise<void> {
    const stale = await this.db
      .select()
      .from(swapOrders)
      .where(
        and(
          inArray(swapOrders.status, ['APPROVAL_REQUIRED', 'BUILT', 'READY']),
          isNull(swapOrders.txHash),
          lt(swapOrders.deadline, Math.floor(Date.now() / 1000)),
        ),
      )
      .orderBy(asc(swapOrders.deadline))
      .limit(20);

    for (const order of stale) {
      await this.db.transaction(async (dbtx) => {
        const [row] = await dbtx
          .update(swapOrders)
          .set({ status: 'EXPIRED', updatedAt: new Date() })
          .where(
            and(
              eq(swapOrders.id, order.id),
              eq(swapOrders.userId, order.userId),
              inArray(swapOrders.status, ['APPROVAL_REQUIRED', 'BUILT', 'READY']),
              isNull(swapOrders.txHash),
              lt(swapOrders.deadline, Math.floor(Date.now() / 1000)),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!row) return;

        await dbtx.insert(swapEvents).values({
          orderId: order.id,
          type: 'expired',
          payload: { reason: 'deadline_passed_before_signing' },
        });

        await this.audit.log(
          {
            userId: order.userId,
            action: 'swap.order_expired',
            entityType: 'swap_order',
            entityId: order.id,
            before: { status: order.status },
            after: { status: 'EXPIRED' },
          },
          { executor: dbtx, strict: true },
        );
      });
    }
  }

  private async safeTrack(order: SwapOrder, latestBlock: number): Promise<void> {
    try {
      await this.track(order, latestBlock);
    } catch (error) {
      this.logger.warn(
        `Swap ${order.id} tracking failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  private async safeTrackApproval(
    approval: typeof tokenApprovals.$inferSelect,
    latestBlock: number,
  ): Promise<void> {
    try {
      await this.trackApproval(approval, latestBlock);
    } catch (error) {
      this.logger.warn(
        `Approval ${approval.id} tracking failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  private async trackApproval(
    approval: typeof tokenApprovals.$inferSelect,
    latestBlock: number,
  ): Promise<void> {
    const txHash = approval.txHash;
    if (!txHash) return;

    const tx = await this.rpc.getTransactionByHash(approval.chain, txHash);

    if (!tx) {
      if (
        approval.submittedAt &&
        Date.now() - approval.submittedAt.getTime() > env.SWAP_DROP_TIMEOUT_SECONDS * 1000
      ) {
        await this.markApproval(approval, 'FAILED', 'approval_tx_not_found');
      }
      return;
    }

    if (
      tx.from.toLowerCase() !== approval.walletAddress.toLowerCase() ||
      !tx.to ||
      tx.to.toLowerCase() !== approval.tokenAddress.toLowerCase() ||
      !approval.calldata ||
      tx.input.toLowerCase() !== approval.calldata.toLowerCase()
    ) {
      await this.markApproval(approval, 'FAILED', 'approval_tx_mismatch');
      return;
    }

    const receipt = await this.rpc.getTransactionReceipt(approval.chain, txHash);

    if (!receipt) {
      if (
        approval.submittedAt &&
        Date.now() - approval.submittedAt.getTime() > env.SWAP_DROP_TIMEOUT_SECONDS * 1000
      ) {
        await this.markApproval(approval, 'FAILED', 'approval_not_mined');
      }
      return;
    }

    if (!receipt.status) {
      await this.markApproval(approval, 'FAILED', 'approval_receipt_failed', receipt.blockNumber);
      return;
    }

    if (latestBlock - receipt.blockNumber + 1 < confirmationsForChain(approval.chain)) return;

    await this.markApproval(approval, 'CONFIRMED', null, receipt.blockNumber);
  }

  private async markApproval(
    approval: typeof tokenApprovals.$inferSelect,
    status: 'CONFIRMED' | 'FAILED',
    reason: string | null,
    blockNumber?: number,
  ): Promise<void> {
    await this.db.transaction(async (dbtx) => {
      const [row] = await dbtx
        .update(tokenApprovals)
        .set({
          status,
          blockNumber: blockNumber ?? approval.blockNumber,
          confirmedAt: status === 'CONFIRMED' ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tokenApprovals.id, approval.id),
            eq(tokenApprovals.userId, approval.userId),
            eq(tokenApprovals.status, 'SUBMITTED'),
          ),
        )
        .returning({ id: tokenApprovals.id });

      if (!row) return;

      await dbtx.insert(swapEvents).values({
        orderId: approval.orderId,
        type: status === 'CONFIRMED' ? 'approval_confirmed' : 'approval_failed',
        payload: { approvalId: approval.id, txHash: approval.txHash, reason, blockNumber },
      });

      await this.audit.log(
        {
          userId: approval.userId,
          action: `swap.approval_${status.toLowerCase()}`,
          entityType: 'token_approval',
          entityId: approval.id,
          after: { status, txHash: approval.txHash, reason, blockNumber: blockNumber ?? null },
        },
        { executor: dbtx, strict: true },
      );
    });
  }

  private async track(order: SwapOrder, latestBlock: number): Promise<void> {
    const originalHash = order.txHash;
    if (!originalHash) return;

    let currentOrder = order;
    let txHash = originalHash;
    let tx = await this.rpc.getTransactionByHash(order.chain, txHash);

    if (!tx && order.walletAddress && order.routerAddress && order.calldata) {
      if (order.nonce !== null) {
        const count = await this.rpc.getTransactionCount(order.chain, order.walletAddress);

        if (count !== null && count > order.nonce) {
          const candidate = await this.rpc.findTransactionByNonce(
            order.chain,
            order.walletAddress,
            order.nonce,
            env.SWAP_REPLACEMENT_LOOKBACK_BLOCKS,
          );

          if (candidate) {
            if (!this.replacement.replacementMatches(order, candidate)) {
              const receipt = await this.rpc.getTransactionReceipt(order.chain, candidate.hash);
              const confirmations = receipt
                ? Math.max(0, latestBlock - receipt.blockNumber + 1)
                : 0;

              if (!receipt || confirmations < confirmationsForChain(order.chain)) {
                await this.replacement.recordTrackingAnomaly(order, 'SWAP_REPLACEMENT_PENDING', {
                  candidateHash: candidate.hash.toLowerCase(),
                  candidateBlock: receipt?.blockNumber ?? candidate.blockNumber,
                  confirmations,
                  nonce: order.nonce,
                });
                return;
              }

              const replaced = await this.confirmations.mark(
                order,
                'REPLACED',
                {
                  reason: 'replacement_not_matching_order',
                  nonce: order.nonce,
                  latestNonce: count,
                  candidateHash: candidate.hash.toLowerCase(),
                  candidateBlock: receipt.blockNumber,
                  confirmations,
                },
                order.txHash,
              );

              if (!replaced) await this.replacement.recheckAdoptionMiss(order);
              return;
            }

            const adopted = await this.replacement.adoptReplacement(order, candidate);

            if (!adopted) {
              await this.replacement.recheckAdoptionMiss(order);
              return;
            }

            tx = candidate;
            txHash = candidate.hash.toLowerCase();
            currentOrder = {
              ...order,
              status: 'PENDING',
              txHash,
              nonce: candidate.nonce ?? order.nonce,
            };
          } else {
            await this.replacement.recordTrackingAnomaly(order, 'SWAP_REPLACEMENT_NOT_FOUND', {
              nonce: order.nonce,
              latestNonce: count,
              lookbackBlocks: env.SWAP_REPLACEMENT_LOOKBACK_BLOCKS,
            });
            return;
          }
        }
      } else {
        const matches = await this.rpc.findMatchingTransactions({
          chain: order.chain,
          owner: order.walletAddress,
          router: order.routerAddress,
          calldata: order.calldata,
          value: order.transactionValue ?? '0',
          lookbackBlocks: env.SWAP_REPLACEMENT_LOOKBACK_BLOCKS,
          sinceTimestamp: Math.floor(
            ((order.submittedAt ?? order.createdAt).getTime() - 120_000) / 1000,
          ),
        });

        if (matches.length !== 1) {
          await this.replacement.recordTrackingAnomaly(
            order,
            matches.length > 1 ? 'SWAP_REPLACEMENT_AMBIGUOUS' : 'SWAP_REPLACEMENT_NOT_FOUND',
            {
              matchCount: matches.length,
              candidateHashes: matches.slice(0, 10).map((item) => item.hash.toLowerCase()),
              lookbackBlocks: env.SWAP_REPLACEMENT_LOOKBACK_BLOCKS,
              submittedAt: order.submittedAt?.toISOString() ?? null,
            },
          );
          return;
        }

        const adopted = await this.replacement.adoptReplacement(order, matches[0]);

        if (!adopted) {
          await this.replacement.recheckAdoptionMiss(order);
          return;
        }

        tx = matches[0];
        txHash = matches[0].hash.toLowerCase();
        currentOrder = {
          ...order,
          status: 'PENDING',
          txHash,
          nonce: matches[0].nonce ?? order.nonce,
        };
      }
    }

    if (!tx) {
      await this.replacement.recordTrackingAnomaly(order, 'SWAP_TX_NOT_FOUND', {
        submittedAt: order.submittedAt?.toISOString() ?? null,
        nonce: order.nonce,
      });
      return;
    }

    const mismatch = this.confirmations.verifyTransaction(currentOrder, tx, txHash);
    if (mismatch) {
      await this.confirmations.mark(currentOrder, 'FAILED', { reason: mismatch, txHash });
      return;
    }

    const receipt = await this.rpc.getTransactionReceipt(order.chain, txHash);

    if (!receipt) {
      await this.confirmations.setPending(currentOrder, tx, 0, latestBlock);
      return;
    }

    if (receipt.transactionHash && receipt.transactionHash.toLowerCase() !== txHash.toLowerCase()) {
      await this.confirmations.mark(currentOrder, 'FAILED', {
        reason: 'receipt_hash_mismatch',
        txHash,
      });
      return;
    }

    if (!receipt.status) {
      await this.confirmations.mark(currentOrder, 'FAILED', {
        reason: 'receipt_failed',
        blockNumber: receipt.blockNumber,
      });
      return;
    }

    const confirmations = Math.max(0, latestBlock - receipt.blockNumber + 1);

    if (confirmations < confirmationsForChain(order.chain)) {
      await this.confirmations.setPending(currentOrder, tx, confirmations, latestBlock, receipt);
      return;
    }

    await this.confirmations.confirm(currentOrder, tx, receipt, confirmations);
  }
}
