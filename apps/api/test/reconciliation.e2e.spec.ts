import { and, eq } from 'drizzle-orm';
import {
  createDb,
  indexedTransactions,
  indexedTransfers,
  swapOrders,
  users,
  watchedAddresses,
} from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OnchainIndexerService } from '../src/modules/reconciliation/onchain-indexer.service';
import { WatchedAddressesService } from '../src/modules/reconciliation/watched-addresses.service';
import type { AuditService } from '../src/shared/audit/audit.service';
import { env } from '../src/shared/config/env';
import { EvmRpcService, type RpcReceipt, type RpcTransaction } from '../src/modules/swap/evm-rpc.service';

const canRun = Boolean(process.env.NEXTER_TEST_DB === '1' && process.env.DATABASE_URL);

const wallet = '0x2222222222222222222222222222222222222222';
const recipient = '0x3333333333333333333333333333333333333333';
const router = '0x6131b5fae19ea4f9d964eac0408e4408b66337b5';
const token = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const txHash = `0x${'b'.repeat(64)}`;
const blockNumber = 900;
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

function topic(address: string): string {
  return `0x${address.slice(2).padStart(64, '0')}`;
}

describe.runIf(canRun)('on-chain indexer provider fallback', () => {
  const created = createDb(process.env.DATABASE_URL ?? '');
  const auditCalls: Array<{ action: string; after: unknown }> = [];
  const rpc = {
    configured: true,
    configuredFor: () => true,
    getBlockNumber: async () => 1000,
    getBlock: async (_chain: string, number: number) => ({
      number,
      timestamp: 1_796_000_000,
      hash: number === 900 ? `0x${'e'.repeat(64)}` : `0x${'c'.repeat(64)}`,
    }),
    getLogs: async () => {
      throw new Error('limit exceeded');
    },
    getBlockTransactions: async (_chain: string, number: number) => {
      if (number !== blockNumber) return [];
      const transaction: RpcTransaction = {
        hash: txHash,
        from: wallet,
        to: router,
        input: '0x',
        value: '0x0',
        nonce: 1,
        blockNumber,
      };
      return [transaction];
    },
    getTransactionReceipt: async (): Promise<RpcReceipt> => ({
      status: true,
      blockNumber,
      blockHash: `0x${'d'.repeat(64)}`,
      transactionHash: txHash,
      gasUsed: '100000',
      effectiveGasPrice: '50000000',
      logs: [
        {
          address: token,
          topics: [transferTopic, topic(wallet), topic(recipient)],
          data: `0x${(1_000_000n).toString(16).padStart(64, '0')}`,
          transactionHash: txHash,
          logIndex: 1,
          blockNumber,
          blockHash: `0x${'d'.repeat(64)}`,
        },
      ],
    }),
  } as unknown as EvmRpcService;
  const audit = {
    log: async (entry: { action: string; after?: unknown }) => {
      auditCalls.push({ action: entry.action, after: entry.after });
    },
  } as unknown as AuditService;
  let indexer: OnchainIndexerService;
  let watched: WatchedAddressesService;
  let userId: string;

  beforeAll(async () => {
    env.RECONCILIATION_ENABLED = true;
    env.SWAP_ROUTER_ALLOWLIST = router;
    env.RECONCILIATION_LOOKBACK_BLOCKS = 100;
    env.RECONCILIATION_MAX_BLOCKS_PER_TICK = 50;

    const [existing] = await created.db.select().from(users).limit(1);
    const [owner] =
      existing
        ? [existing]
        : await created.db
            .insert(users)
            .values({ email: `indexer-${Date.now()}@example.com`, passwordHash: 'test' })
            .returning();

    userId = owner.id;
    await created.db
      .delete(watchedAddresses)
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));
    await created.db.insert(watchedAddresses).values({
      userId,
      chain: 'bsc',
      address: wallet,
      label: 'test',
      enabled: true,
    });
    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, txHash));
    await created.db.delete(indexedTransactions).where(eq(indexedTransactions.txHash, txHash));

    indexer = new OnchainIndexerService(created.db, created.pool, rpc, audit);
    watched = new WatchedAddressesService(created.db, audit);
  });

  beforeEach(async () => {
    auditCalls.length = 0;
    await created.db
      .delete(swapOrders)
      .where(and(eq(swapOrders.userId, userId), eq(swapOrders.walletAddress, wallet)));
    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, txHash));
    await created.db.delete(indexedTransactions).where(eq(indexedTransactions.txHash, txHash));
    await created.db
      .update(watchedAddresses)
      .set({
        lastIndexedBlock: null,
        lastIndexedAt: null,
        lastIndexedBlockHash: null,
        lastIndexError: null,
        updatedAt: new Date(),
      })
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));
  });

  afterAll(async () => {
    await created.db
      .delete(swapOrders)
      .where(and(eq(swapOrders.userId, userId), eq(swapOrders.walletAddress, wallet)));
    await created.db
      .delete(watchedAddresses)
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));
    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, txHash));
    await created.db.delete(indexedTransactions).where(eq(indexedTransactions.txHash, txHash));
    await created.pool.end();
  });

  it('falls back to block scanning when eth_getLogs is rejected', async () => {
    await indexer.tick();

    const [watch] = await created.db
      .select()
      .from(watchedAddresses)
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)))
      .limit(1);

    expect(watch.lastIndexedBlock).toBe(949);
    expect(watch.lastIndexError).toBeNull();

    const transfers = await created.db
      .select()
      .from(indexedTransfers)
      .where(eq(indexedTransfers.txHash, txHash));
    expect(transfers).toHaveLength(1);
    expect(transfers[0].amount).toBe('1000000');

    const transactions = await created.db
      .select()
      .from(indexedTransactions)
      .where(eq(indexedTransactions.txHash, txHash));
    expect(transactions).toHaveLength(1);
    expect(transactions[0].status).toBe(true);
  }, 30_000);

  it('reports stale coverage and starts from the oldest open order', async () => {
    await created.db.insert(swapOrders).values({
      userId,
      chain: 'bsc',
      walletAddress: wallet,
      tokenIn: token,
      tokenOut: recipient,
      tokenInSymbol: 'USDC',
      tokenOutSymbol: 'BASED',
      amountIn: '1',
      amountOut: '2',
      minOut: '1.9',
      slippageBps: 50,
      routeSummary: {},
      quoteExpiresAt: new Date(Date.now() + 60_000),
      builtBlockNumber: 900,
      builtAt: new Date(),
      status: 'AWAITING_SIGNATURE',
      reconciliationState: 'PENDING',
    });

    await indexer.tick();

    const coverage = await watched.coverage(userId, 'bsc', wallet);
    expect(coverage.lastIndexedBlock).toBeGreaterThanOrEqual(900);
    expect(coverage.healthy).toBe(true);

    await created.db
      .update(watchedAddresses)
      .set({ lastIndexedAt: new Date(Date.now() - 10 * 60_000) })
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));

    expect((await watched.coverage(userId, 'bsc', wallet)).healthy).toBe(false);
  }, 30_000);

  it('rewinds and re-indexes when the stored block hash is no longer canonical', async () => {
    await created.db
      .update(watchedAddresses)
      .set({
        lastIndexedBlock: 900,
        lastIndexedBlockHash: `0x${'f'.repeat(64)}`,
        lastIndexedAt: new Date(),
      })
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));

    await indexer.tick();

    const [watch] = await created.db
      .select()
      .from(watchedAddresses)
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)))
      .limit(1);

    expect(watch.lastIndexedBlock).toBe(940);
    expect(auditCalls.some((entry) => entry.action === 'reconciliation.reorg_rewind')).toBe(true);
  }, 30_000);
});
