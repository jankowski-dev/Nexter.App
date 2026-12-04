import { and, eq } from 'drizzle-orm';
import {
  createDb,
  indexedTransactions,
  indexedTransfers,
  swapEvents,
  swapOrderEvidence,
  swapOrders,
  transactions,
  users,
  watchedAddresses,
} from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SwapReconcilerService } from '../src/modules/swap/swap-reconciler.service';
import type { NotificationsService } from '../src/modules/notifications/notifications.service';
import { WatchedAddressesService } from '../src/modules/reconciliation/watched-addresses.service';
import type { AuditService } from '../src/shared/audit/audit.service';
import { env } from '../src/shared/config/env';
import { EvmRpcService, type RpcReceipt } from '../src/modules/swap/evm-rpc.service';
import { SwapTrackingService } from '../src/modules/swap/swap-tracking.service';
import type { AccountsService } from '../src/modules/accounting/accounts.service';
import type { AssetsService } from '../src/modules/accounting/assets.service';
import type { LedgerService } from '../src/modules/accounting/ledger.service';
import type { MatchEvidence } from '../src/modules/swap/swap-match';

const canRun = Boolean(process.env.NEXTER_TEST_DB === '1' && process.env.DATABASE_URL);

class EvidenceTrackingService extends SwapTrackingService {
  override async accountConfirmedOrder(): Promise<void> {
    // The ledger path is covered by the normal swap e2e; this test pins the evidence update.
  }
}

const wallet = '0x4444444444444444444444444444444444444444';
const router = '0x6131b5fae19ea4f9d964eac0408e4408b66337b5';
const unknownRouter = '0x9999999999999999999999999999999999999999';
const tokenIn = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const tokenOut = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';
const landedHash = `0x${'a'.repeat(64)}`;

describe.runIf(canRun)('swap intent reconciler', () => {
  const created = createDb(process.env.DATABASE_URL ?? '');
  const auditCalls: string[] = [];
  const notifications: Array<{ type: string; payload: Record<string, unknown> }> = [];
  let userId: string;
  let ledgerTransactionId: string;
  let orderId: string;
  let watched: WatchedAddressesService;
  let reconciler: SwapReconcilerService;
  let confirmCalls = 0;
  let receiptStatus = true;
  let blockHash = `0x${'b'.repeat(64)}`;
  let indexedBlockHash = `0x${'b'.repeat(64)}`;

  const rpc = {
    configured: true,
    configuredFor: () => true,
    getBlockNumber: async () => 1000,
    getTransactionCount: async () => 7,
    getTransactionReceipt: async (): Promise<RpcReceipt> => ({
      status: receiptStatus,
      blockNumber: 995,
      blockHash: indexedBlockHash,
      transactionHash: landedHash,
      gasUsed: '100000',
      effectiveGasPrice: '50000000',
      logs: [],
    }),
    getBlock: async () => ({
      number: 995,
      timestamp: 1_796_000_000,
      hash: blockHash,
    }),
  } as unknown as EvmRpcService;

  const audit = {
    log: async (entry: { action: string }) => {
      auditCalls.push(entry.action);
    },
  } as unknown as AuditService;

  const notificationService = {
    create: async (input: { type: string; payload: Record<string, unknown> }) => {
      notifications.push(input);
      return input;
    },
  } as unknown as NotificationsService;

  const tracking = {
    confirmFromEvidence: async (id: string, evidence: MatchEvidence) => {
      confirmCalls += 1;
      const [row] = await created.db
        .update(swapOrders)
        .set({
          status: 'CONFIRMED',
          txHash: evidence.txHash,
          blockNumber: evidence.blockNumber,
          accountingTransactionId: ledgerTransactionId,
          reconciliationState: 'DONE',
          updatedAt: new Date(),
        })
        .where(eq(swapOrders.id, id))
        .returning();
      return row ?? null;
    },
    accountConfirmedOrder: async () => undefined,
  } as unknown as SwapTrackingService;

  beforeAll(async () => {
    env.SWAP_RECONCILER_ENABLED = true;
    env.SWAP_RECONCILER_DRY_RUN = false;
    env.SWAP_RECONCILER_STALE_SECONDS_BSC = 300;
    env.SWAP_RECONCILER_NOT_FOUND_SECONDS_BSC = 60;
    env.SWAP_ROUTER_ALLOWLIST = router;
    env.SWAP_BSC_CONFIRMATIONS = 3;
    env.RECONCILIATION_INDEX_INTERVAL_SECONDS = 5;

    const [existing] = await created.db.select().from(users).limit(1);
    const [owner] =
      existing
        ? [existing]
        : await created.db
            .insert(users)
            .values({ email: `reconciler-${Date.now()}@example.com`, passwordHash: 'test' })
            .returning();
    userId = owner.id;

    const [ledgerTx] = await created.db
      .insert(transactions)
      .values({
        userId,
        type: 'trade',
        subtype: 'swap',
        source: 'manual',
        sourceId: `reconciler-test-${Date.now()}`,
        occurredAt: new Date(),
      })
      .returning();
    ledgerTransactionId = ledgerTx.id;

    await created.db.insert(watchedAddresses).values({
      userId,
      chain: 'bsc',
      address: wallet,
      label: 'test',
      enabled: true,
      lastIndexedBlock: 1000,
      lastIndexedAt: new Date(),
    });

    watched = new WatchedAddressesService(created.db, audit);
    reconciler = new SwapReconcilerService(
      created.db,
      created.pool,
      rpc,
      tracking,
      watched,
      notificationService,
      audit,
    );
  });

  beforeEach(async () => {
    confirmCalls = 0;
    notifications.length = 0;
    auditCalls.length = 0;
    receiptStatus = true;
    blockHash = `0x${'b'.repeat(64)}`;
    indexedBlockHash = `0x${'b'.repeat(64)}`;

    await created.db.delete(swapOrders).where(eq(swapOrders.userId, userId));
    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, landedHash));
    await created.db.delete(indexedTransactions).where(eq(indexedTransactions.txHash, landedHash));
    await created.db
      .update(watchedAddresses)
      .set({
        lastIndexedAt: new Date(),
        lastIndexedBlock: 1000,
        lastIndexError: null,
      })
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));

    const [order] = await created.db
      .insert(swapOrders)
      .values({
        userId,
        chain: 'bsc',
        walletAddress: wallet,
        tokenIn,
        tokenOut,
        tokenInSymbol: 'USDC',
        tokenOutSymbol: 'BASED',
        amountIn: '1.000000000000000000',
        amountInUsd: '1.00000000',
        amountOut: '2.000000000000000000',
        minOut: '1.900000000000000000',
        slippageBps: 50,
        routeSummary: { amountInUsd: '1.00', amountOutUsd: '2.00' },
        quoteExpiresAt: new Date(Date.now() + 60_000),
        builtAt: new Date(Date.now() - 120_000),
        builtBlockNumber: 990,
        status: 'FAILED',
        reconciliationState: 'PENDING',
      })
      .returning();
    orderId = order.id;

    await created.db.insert(indexedTransfers).values([
      {
        chain: 'bsc',
        eventKey: `bsc:${landedHash}:1`,
        txHash: landedHash,
        logIndex: 1,
        blockNumber: 995,
        fromAddress: wallet,
        toAddress: router,
        assetAddress: tokenIn,
        amount: '1000000000000000000',
      },
      {
        chain: 'bsc',
        eventKey: `bsc:${landedHash}:2`,
        txHash: landedHash,
        logIndex: 2,
        blockNumber: 995,
        fromAddress: router,
        toAddress: wallet,
        assetAddress: tokenOut,
        amount: '2000000000000000000',
      },
    ]);
    await created.db.insert(indexedTransactions).values({
      chain: 'bsc',
      txHash: landedHash,
      blockNumber: 995,
      blockHash: indexedBlockHash,
      fromAddress: wallet,
      toAddress: router,
      value: '0',
      input: '0x',
      status: true,
    });
  });

  afterAll(async () => {
    await created.db.delete(swapOrders).where(eq(swapOrders.userId, userId));
    await created.db
      .delete(watchedAddresses)
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));
    await created.pool.end();
  });

  it('confirms and accounts a landed swap that the old tracker marked failed', async () => {
    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);

    expect(row.status).toBe('CONFIRMED');
    expect(row.txHash).toBe(landedHash);
    expect(row.accountingTransactionId).toBe(ledgerTransactionId);
    expect(confirmCalls).toBe(1);

    await reconciler.tick();
    expect(confirmCalls).toBe(1);
  }, 30_000);

  it('confirms an order from evidence and records the evidence once', async () => {
    const evidenceTracking = new EvidenceTrackingService(
      created.db,
      created.pool,
      rpc,
      {} as AccountsService,
      {} as AssetsService,
      {} as LedgerService,
      audit,
    );
    const evidence: MatchEvidence = {
      orderId,
      txHash: landedHash,
      blockNumber: 995,
      executedAmountIn: '1.000000000000000000',
      executedAmountOut: '2.000000000000000000',
      transferIds: ['transfer-1', 'transfer-2'],
      matchType: 'token_flow',
    };

    const first = await evidenceTracking.confirmFromEvidence(orderId, evidence);
    expect(first).toMatchObject({
      status: 'CONFIRMED',
      txHash: landedHash,
      reconciliationState: 'ACCOUNTING',
    });

    const evidenceRows = await created.db
      .select()
      .from(swapOrderEvidence)
      .where(eq(swapOrderEvidence.orderId, orderId));
    expect(evidenceRows).toHaveLength(1);
    expect(evidenceRows[0].matchType).toBe('token_flow');

    const events = await created.db
      .select()
      .from(swapEvents)
      .where(and(eq(swapEvents.orderId, orderId), eq(swapEvents.type, 'confirmed')));
    expect(events).toHaveLength(1);
    expect(auditCalls).toContain('swap.order_reconciled');

    expect(await evidenceTracking.confirmFromEvidence(orderId, evidence)).toBeNull();
  }, 30_000);

  it('skips a LEGACY order', async () => {
    await created.db
      .update(swapOrders)
      .set({ reconciliationState: 'LEGACY' })
      .where(eq(swapOrders.id, orderId));

    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.status).toBe('FAILED');
    expect(confirmCalls).toBe(0);
  }, 30_000);

  it('sets CHAIN_UNKNOWN when indexer coverage is stale or the wallet has a pending nonce', async () => {
    await created.db
      .update(watchedAddresses)
      .set({ lastIndexedAt: new Date(Date.now() - 10 * 60_000) })
      .where(and(eq(watchedAddresses.userId, userId), eq(watchedAddresses.address, wallet)));

    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.reconciliationState).toBe('CHAIN_UNKNOWN');
    expect(confirmCalls).toBe(0);
  }, 30_000);

  it('sets NOT_FOUND only when coverage is healthy and there is no pending nonce', async () => {
    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, landedHash));
    await created.db.delete(indexedTransactions).where(eq(indexedTransactions.txHash, landedHash));
    await created.db
      .update(swapOrders)
      .set({ builtAt: new Date(Date.now() - 10 * 60_000) })
      .where(eq(swapOrders.id, orderId));

    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.reconciliationState).toBe('NOT_FOUND');
    expect(notifications.some((item) => item.type === 'swap.not_found')).toBe(true);
  }, 30_000);

  it('escalates a transaction to an unknown router instead of accounting it', async () => {
    await created.db
      .update(indexedTransactions)
      .set({ toAddress: unknownRouter })
      .where(eq(indexedTransactions.txHash, landedHash));

    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.reconciliationState).toBe('ACTION_REQUIRED');
    expect(confirmCalls).toBe(0);
  }, 30_000);

  it('escalates a reorg after accounting without reversing the ledger', async () => {
    await created.db
      .update(swapOrders)
      .set({
        status: 'CONFIRMED',
        txHash: landedHash,
        blockNumber: 995,
        accountingTransactionId: ledgerTransactionId,
        reconciliationState: 'DONE',
        updatedAt: new Date(),
      })
      .where(eq(swapOrders.id, orderId));
    blockHash = `0x${'c'.repeat(64)}`;

    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.reconciliationState).toBe('ACTION_REQUIRED');
    expect(row.reconciliationError).toBe('reorg_after_accounting');
    expect(confirmCalls).toBe(0);
  }, 30_000);
});
