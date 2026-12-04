import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { and, eq, inArray, isNotNull, isNull, min } from 'drizzle-orm';
import {
  assets,
  chains,
  indexedTransactions,
  indexedTransfers,
  swapOrders,
  watchedAddresses,
  type Database,
  type DbExecutor,
} from '@nexter/db';
import type { Pool, PoolClient } from 'pg';
import { AuditService } from '../../shared/audit/audit.service';
import { env } from '../../shared/config/env';
import { DB, DB_POOL } from '../../shared/db/db.module';
import {
  EvmRpcService,
  type RpcLog,
  type RpcReceipt,
  type RpcTransaction,
} from '../swap/evm-rpc.service';
import { routerAllowlist } from '../swap/swap-allowlists';
import { getSwapChain } from '../swap/token-registry';
import { nextLogRange } from './indexer-range';

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const INDEXER_LOCK_KEY = '5712345678901236';

function padTopicAddress(address: string): string {
  return `0x${address.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`;
}

function topicAddress(topic: string | undefined): string | null {
  if (!topic || !/^0x[0-9a-fA-F]{64}$/.test(topic)) return null;
  return `0x${topic.slice(-40).toLowerCase()}`;
}

@Injectable()
export class OnchainIndexerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OnchainIndexerService.name);
  private readonly logRanges = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DB_POOL) private readonly pool: Pool,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
  ) {}

  onApplicationBootstrap(): void {
    if (env.NODE_ENV === 'test' || !env.RECONCILIATION_ENABLED || !this.rpc.configured) return;

    this.timer = setInterval(() => {
      void this.tick();
    }, env.RECONCILIATION_INDEX_INTERVAL_SECONDS * 1000);
    this.timer.unref();
    this.logger.log(
      `On-chain indexer started (${env.RECONCILIATION_INDEX_INTERVAL_SECONDS}s interval)`,
    );
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running || !env.RECONCILIATION_ENABLED) return;
    this.running = true;
    let client: PoolClient | null = null;
    let locked = false;
    let destroyConnection = false;

    try {
      client = await this.pool.connect();
      const lease = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock($1::bigint) as locked',
        [INDEXER_LOCK_KEY],
      );

      locked = lease.rows[0]?.locked === true;
      if (!locked) return;

      await this.indexAll();
    } catch (error) {
      this.logger.warn(
        `On-chain indexer tick failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      if (client) {
        if (locked) {
          try {
            await client.query('select pg_advisory_unlock($1::bigint)', [INDEXER_LOCK_KEY]);
          } catch (error) {
            destroyConnection = true;
            this.logger.warn(
              `On-chain indexer advisory unlock failed: ${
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

  async backfill(
    chain: string,
    address: string,
    fromBlock: number,
    toBlock: number,
  ): Promise<number> {
    if (fromBlock > toBlock) return 0;

    const tokenAddresses = await this.tokenAddressesFor(chain);
    const blockCache = new Map<
      number,
      Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>
    >();

    return this.indexRange(
      chain,
      address.toLowerCase(),
      fromBlock,
      toBlock,
      tokenAddresses,
      blockCache,
    );
  }

  private async tokenAddressesFor(chain: string): Promise<string[]> {
    const chainConfig = getSwapChain(chain);
    const assetRows = await this.db
      .select({ address: assets.contractAddress })
      .from(assets)
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(and(eq(chains.code, chain), isNotNull(assets.contractAddress)));

    return [
      ...new Set([
        ...(chainConfig?.tokens.filter((token) => !token.native).map((token) => token.address) ??
          []),
        ...assetRows.map((row) => row.address as string),
      ]),
    ].map((item) => item.toLowerCase());
  }

  private async indexAll(): Promise<void> {
    const watches = await this.db
      .select()
      .from(watchedAddresses)
      .where(eq(watchedAddresses.enabled, true))
      .orderBy(watchedAddresses.chain, watchedAddresses.createdAt);

    const byChain = new Map<string, typeof watches>();
    for (const watch of watches) {
      const list = byChain.get(watch.chain) ?? [];
      list.push(watch);
      byChain.set(watch.chain, list);
    }

    for (const [chain, chainWatches] of byChain) {
      if (!this.rpc.configuredFor(chain)) continue;

      const latest = await this.rpc.getBlockNumber(chain);
      if (latest === null) continue;

      const tokenAddresses = await this.tokenAddressesFor(chain);
      const blockCache = new Map<
        number,
        Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>
      >();

      for (const watch of chainWatches) {
        let from =
          watch.lastIndexedBlock === null
            ? Math.max(0, latest - env.RECONCILIATION_LOOKBACK_BLOCKS)
            : watch.lastIndexedBlock + 1;

        if (watch.lastIndexedBlock === null) {
          const [oldest] = await this.db
            .select({ block: min(swapOrders.builtBlockNumber) })
            .from(swapOrders)
            .where(
              and(
                eq(swapOrders.userId, watch.userId),
                eq(swapOrders.chain, chain),
                isNull(swapOrders.accountingTransactionId),
                inArray(swapOrders.reconciliationState, ['PENDING', 'CHAIN_UNKNOWN', 'MATCHED']),
                isNotNull(swapOrders.builtBlockNumber),
              ),
            );

          if (oldest?.block !== null && oldest?.block !== undefined) {
            from = oldest.block;
          }
        }

        if (watch.lastIndexedBlock !== null && watch.lastIndexedBlockHash) {
          const current = await this.rpc.getBlock(chain, watch.lastIndexedBlock);

          if (current && current.hash.toLowerCase() !== watch.lastIndexedBlockHash.toLowerCase()) {
            from = Math.max(0, watch.lastIndexedBlock - env.RECONCILIATION_REORG_REWIND_BLOCKS + 1);
            await this.audit.log(
              {
                userId: watch.userId,
                action: 'reconciliation.reorg_rewind',
                entityType: 'watched_address',
                entityId: watch.id,
                before: {
                  lastIndexedBlock: watch.lastIndexedBlock,
                  lastIndexedBlockHash: watch.lastIndexedBlockHash,
                },
                after: { fromBlock: from, currentHash: current.hash },
              },
              { strict: true },
            );
          }
        }

        if (from > latest) {
          await this.db
            .update(watchedAddresses)
            .set({
              lastIndexedAt: new Date(),
              lastIndexError: null,
              updatedAt: new Date(),
            })
            .where(eq(watchedAddresses.id, watch.id));
          continue;
        }

        const to = Math.min(latest, from + this.maxBlocksForChain(chain) - 1);

        try {
          const indexed = await this.indexRange(
            chain,
            watch.address,
            from,
            to,
            tokenAddresses,
            blockCache,
          );
          const tip = await this.rpc.getBlock(chain, to);
          await this.db.transaction(async (tx) => {
            await tx
              .update(watchedAddresses)
              .set({
                lastIndexedBlock: to,
                lastIndexedAt: new Date(),
                lastIndexedBlockHash: tip?.hash ?? null,
                lastIndexError: null,
                updatedAt: new Date(),
              })
              .where(eq(watchedAddresses.id, watch.id));

            if (indexed > 0) {
              await this.audit.log(
                {
                  userId: watch.userId,
                  action: 'reconciliation.indexer_tick',
                  entityType: 'watched_address',
                  entityId: watch.id,
                  after: { chain, address: watch.address, fromBlock: from, toBlock: to, indexed },
                },
                { executor: tx, strict: true },
              );
            }
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'unknown error';
          this.logger.warn(`Indexer failed for ${chain} ${watch.address}: ${message}`);
          await this.db
            .update(watchedAddresses)
            .set({
              lastIndexError: message.slice(0, 500),
              lastIndexedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(watchedAddresses.id, watch.id));
        }
      }
    }
  }

  private maxBlocksForChain(chain: string): number {
    return chain === 'ethereum'
      ? Math.min(9, env.RECONCILIATION_MAX_BLOCKS_PER_TICK)
      : env.RECONCILIATION_MAX_BLOCKS_PER_TICK;
  }

  private defaultLogRange(chain: string): number {
    return chain === 'ethereum' ? Math.min(9, env.RECONCILIATION_MAX_BLOCKS_PER_TICK) : 50;
  }

  private async getLogsWithFallback(
    chain: string,
    filter: { fromBlock: number; toBlock: number; address: string[]; topics: Array<string | null> },
  ): Promise<RpcLog[] | null> {
    let range = this.logRanges.get(chain) ?? this.defaultLogRange(chain);
    const logs: RpcLog[] = [];
    let cursor = filter.fromBlock;

    while (cursor <= filter.toBlock) {
      const to = Math.min(filter.toBlock, cursor + range - 1);
      let result: RpcLog[] | null = null;

      while (result === null) {
        try {
          result = await this.rpc.getLogs(chain, {
            fromBlock: cursor,
            toBlock: to,
            address: filter.address,
            topics: filter.topics,
          });
        } catch (error) {
          const next = nextLogRange(range, error);

          if (next === null) {
            this.logger.warn(
              `${chain} log query failed at ${cursor}-${to}: ${
                error instanceof Error ? error.message : 'unknown error'
              }; falling back to block scanning`,
            );
            return null;
          }

          range = next;
          this.logRanges.set(chain, range);
        }
      }

      logs.push(...result);
      this.logRanges.set(chain, range);
      cursor = to + 1;
    }

    return logs;
  }

  private async indexRange(
    chain: string,
    address: string,
    fromBlock: number,
    toBlock: number,
    tokenAddresses: string[],
    blockCache: Map<number, Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>>,
  ): Promise<number> {
    const padded = padTopicAddress(address);
    let logs: RpcLog[] | null = [];

    if (tokenAddresses.length > 0) {
      const incoming = await this.getLogsWithFallback(chain, {
        fromBlock,
        toBlock,
        address: tokenAddresses,
        topics: [TRANSFER_TOPIC, null, padded],
      });
      const outgoing =
        incoming === null
          ? null
          : await this.getLogsWithFallback(chain, {
              fromBlock,
              toBlock,
              address: tokenAddresses,
              topics: [TRANSFER_TOPIC, padded],
            });

      if (incoming === null || outgoing === null) {
        return this.scanBlocks(chain, address, fromBlock, toBlock, tokenAddresses, blockCache);
      }

      logs = [...incoming, ...outgoing];
    }

    const unique = new Map<string, RpcLog>();
    for (const log of logs) {
      if (!log.transactionHash || log.logIndex === undefined) continue;
      unique.set(`${log.transactionHash.toLowerCase()}:${log.logIndex}`, log);
    }

    let indexed = 0;
    for (const log of unique.values()) {
      if (await this.insertLogTransfer(chain, log)) indexed += 1;
    }

    indexed += await this.indexTransactionsAndNative(
      chain,
      address,
      fromBlock,
      toBlock,
      blockCache,
      false,
    );

    return indexed;
  }

  private async scanBlocks(
    chain: string,
    address: string,
    fromBlock: number,
    toBlock: number,
    tokenAddresses: string[],
    blockCache: Map<number, Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>>,
  ): Promise<number> {
    const routers = new Set(routerAllowlist(chain).map((item) => item.toLowerCase()));
    let indexed = 0;

    for (let blockNumber = fromBlock; blockNumber <= toBlock; blockNumber += 1) {
      const transactions = await this.getBlockTransactions(chain, blockNumber, blockCache);

      for (const tx of transactions) {
        const touched =
          tx.from.toLowerCase() === address.toLowerCase() ||
          tx.to?.toLowerCase() === address.toLowerCase();

        if (!touched || !tx.to) continue;

        const value = this.nativeValue(tx);
        const fromWallet = tx.from.toLowerCase() === address.toLowerCase();

        await this.insertTransaction(this.db, {
          chain,
          txHash: tx.hash.toLowerCase(),
          blockNumber: tx.blockNumber ?? blockNumber,
          blockHash: null,
          fromAddress: tx.from.toLowerCase(),
          toAddress: tx.to.toLowerCase(),
          value,
          input: tx.input,
        });

        if (value !== '0') {
          const created = await this.insertTransfer(this.db, {
            chain,
            eventKey: `${chain}:${tx.hash.toLowerCase()}:native`,
            txHash: tx.hash.toLowerCase(),
            logIndex: -1,
            blockNumber: tx.blockNumber ?? blockNumber,
            blockHash: null,
            fromAddress: tx.from.toLowerCase(),
            toAddress: tx.to.toLowerCase(),
            assetAddress: null,
            amount: value,
          });

          if (created) indexed += 1;
        }

        const candidate =
          routers.has(tx.to.toLowerCase()) || value !== '0' || (fromWallet && tx.input !== '0x');

        if (!candidate) continue;

        const receipt = await this.rpc.getTransactionReceipt(chain, tx.hash);

        if (!receipt) continue;

        await this.updateTransactionReceipt(chain, tx.hash, receipt);

        for (const log of receipt.logs) {
          if (await this.insertLogTransfer(chain, log, tokenAddresses)) indexed += 1;
        }
      }
    }

    return indexed;
  }

  private async indexTransactionsAndNative(
    chain: string,
    address: string,
    fromBlock: number,
    toBlock: number,
    blockCache: Map<number, Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>>,
    fetchReceipts: boolean,
  ): Promise<number> {
    let indexed = 0;

    for (let blockNumber = fromBlock; blockNumber <= toBlock; blockNumber += 1) {
      const transactions = await this.getBlockTransactions(chain, blockNumber, blockCache);
      const block = await this.rpc.getBlock(chain, blockNumber);
      const blockHash = block?.hash ?? null;

      for (const tx of transactions) {
        if (!tx.to) continue;
        if (
          tx.from.toLowerCase() !== address.toLowerCase() &&
          tx.to.toLowerCase() !== address.toLowerCase()
        ) {
          continue;
        }

        const value = this.nativeValue(tx);
        await this.insertTransaction(this.db, {
          chain,
          txHash: tx.hash.toLowerCase(),
          blockNumber: tx.blockNumber ?? blockNumber,
          blockHash,
          fromAddress: tx.from.toLowerCase(),
          toAddress: tx.to.toLowerCase(),
          value,
          input: tx.input,
        });

        if (fetchReceipts) {
          const receipt = await this.rpc.getTransactionReceipt(chain, tx.hash);

          if (receipt) {
            await this.updateTransactionReceipt(chain, tx.hash, receipt);
          }
        }

        if (value === '0') continue;

        const created = await this.insertTransfer(this.db, {
          chain,
          eventKey: `${chain}:${tx.hash.toLowerCase()}:native`,
          txHash: tx.hash.toLowerCase(),
          logIndex: -1,
          blockNumber: tx.blockNumber ?? blockNumber,
          blockHash: null,
          fromAddress: tx.from.toLowerCase(),
          toAddress: tx.to.toLowerCase(),
          assetAddress: null,
          amount: value,
        });

        if (created) indexed += 1;
      }
    }

    return indexed;
  }

  private nativeValue(tx: RpcTransaction): string {
    try {
      const value = BigInt(tx.value || '0x0');
      if (value <= 0n) return '0';
      const amount = value.toString();
      return amount.length > 78 ? '0' : amount;
    } catch {
      return '0';
    }
  }

  private async getBlockTransactions(
    chain: string,
    blockNumber: number,
    blockCache: Map<number, Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>>,
  ): Promise<Awaited<ReturnType<EvmRpcService['getBlockTransactions']>>> {
    const cached = blockCache.get(blockNumber);
    if (cached) return cached;

    const transactions = await this.rpc.getBlockTransactions(chain, blockNumber);
    blockCache.set(blockNumber, transactions);
    return transactions;
  }

  private async insertLogTransfer(
    chain: string,
    log: RpcLog,
    allowedAddresses?: string[],
  ): Promise<boolean> {
    if (log.topics.length < 3 || log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC) return false;
    if (!log.transactionHash || log.logIndex === undefined) return false;

    if (allowedAddresses && !allowedAddresses.includes(log.address.toLowerCase())) return false;

    const from = topicAddress(log.topics[1]);
    const to = topicAddress(log.topics[2]);

    if (!from || !to) return false;
    if (!/^0x[0-9a-fA-F]{64}$/.test(log.data)) return false;

    let amount: string;
    try {
      amount = BigInt(log.data).toString();
    } catch {
      return false;
    }

    if (amount.length > 78) return false;

    const txHash = log.transactionHash.toLowerCase();
    return this.insertTransfer(this.db, {
      chain,
      eventKey: `${chain}:${txHash}:${log.logIndex}`,
      txHash,
      logIndex: log.logIndex,
      blockNumber: log.blockNumber ?? 0,
      blockHash: log.blockHash ?? null,
      fromAddress: from,
      toAddress: to,
      assetAddress: log.address.toLowerCase(),
      amount,
    });
  }

  private async insertTransaction(
    executor: DbExecutor,
    value: typeof indexedTransactions.$inferInsert,
  ): Promise<void> {
    await executor
      .insert(indexedTransactions)
      .values(value)
      .onConflictDoNothing({ target: [indexedTransactions.chain, indexedTransactions.txHash] });
  }

  private async updateTransactionReceipt(
    chain: string,
    txHash: string,
    receipt: RpcReceipt,
  ): Promise<void> {
    await this.db
      .update(indexedTransactions)
      .set({
        status: receipt.status,
        gasUsed: receipt.gasUsed,
        effectiveGasPrice: receipt.effectiveGasPrice,
        blockHash: receipt.blockHash,
      })
      .where(
        and(
          eq(indexedTransactions.chain, chain),
          eq(indexedTransactions.txHash, txHash.toLowerCase()),
        ),
      );
  }

  private async insertTransfer(
    executor: DbExecutor,
    value: typeof indexedTransfers.$inferInsert,
  ): Promise<boolean> {
    const [row] = await executor
      .insert(indexedTransfers)
      .values(value)
      .onConflictDoNothing({ target: indexedTransfers.eventKey })
      .returning({ id: indexedTransfers.id });

    return Boolean(row);
  }
}
