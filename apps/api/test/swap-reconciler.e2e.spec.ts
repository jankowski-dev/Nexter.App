import { and, eq } from 'drizzle-orm';
import {
  createDb,
  indexedTransactions,
  indexedTransfers,
  notifications as notificationsTable,
  swapAccountingRepairs,
  swapEvents,
  swapOrderEvidence,
  swapOrders,
  transactions,
  users,
  watchedAddresses,
} from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SwapAccountingRepairService } from '../src/modules/swap/swap-accounting-repair.service';
import { SwapReconcilerService } from '../src/modules/swap/swap-reconciler.service';
import { SwapService } from '../src/modules/swap/swap.service';
import type { AuthContext } from '../src/modules/auth/auth.types';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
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
const other = '0x5555555555555555555555555555555555555555';
const router = '0x6131b5fae19ea4f9d964eac0408e4408b66337b5';
const unknownRouter = '0x9999999999999999999999999999999999999999';
const tokenIn = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const tokenOut = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';
const landedHash = `0x${'a'.repeat(64)}`;

describe.runIf(canRun)('swap intent reconciler', () => {
  const created = createDb(process.env.DATABASE_URL ?? '');
  const auditCalls: string[] = [];
  const notifications: Array<{ type: string; payload: Record<string, unknown> }> = [];
  const repairDeposits: Array<Record<string, unknown>> = [];
  let userId: string;
  let ledgerTransactionId: string;
  let orderId: string;
  let watched: WatchedAddressesService;
  let reconciler: SwapReconcilerService;
  let confirmCalls = 0;
  let receiptStatus = true;
  let pendingNonce = 7;
  let blockHash = `0x${'b'.repeat(64)}`;
  let indexedBlockHash = `0x${'b'.repeat(64)}`;

  const rpc = {
    configured: true,
    configuredFor: () => true,
    getBlockNumber: async () => 1000,
    getTransactionCount: async (
      _chain: string,
      _owner: string,
      tag: 'latest' | 'pending' = 'latest',
    ) => (tag === 'pending' ? pendingNonce : 7),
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
    createOnce: async (input: { type: string; payload: Record<string, unknown> }) => {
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
    env.SWAP_REPAIR_ENABLED = true;
    env.RECONCILIATION_INDEX_INTERVAL_SECONDS = 5;

    const [existing] = await created.db.select().from(users).limit(1);
    const [owner] = existing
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
    repairDeposits.length = 0;
    receiptStatus = true;
    pendingNonce = 7;
    env.SWAP_RECONCILER_DRY_RUN = false;
    blockHash = `0x${'b'.repeat(64)}`;
    indexedBlockHash = `0x${'b'.repeat(64)}`;

    await created.db.delete(notificationsTable).where(eq(notificationsTable.userId, userId));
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

  function makeSwapService(trackingImpl: SwapTrackingService): SwapService {
    return new SwapService(
      created.db,
      {} as never,
      rpc,
      audit,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      trackingImpl,
    );
  }

  function makeRepairService(
    trackingImpl: SwapTrackingService,
    cashEquivalent = true,
  ): SwapAccountingRepairService {
    return new SwapAccountingRepairService(
      created.db,
      created.pool,
      rpc,
      trackingImpl,
      {
        walletsForChain: async () => [{ id: '00000000-0000-4000-8000-000000000010' }],
        requireWalletForChain: async () => ({
          id: '00000000-0000-4000-8000-000000000010',
        }),
      } as unknown as AccountsService,
      {
        ensureForSwapToken: async () => ({
          id: '00000000-0000-4000-8000-000000000011',
          isCashEquivalent: cashEquivalent,
        }),
      } as unknown as AssetsService,
      {
        createManual: async (
          _userId: string,
          input: Record<string, unknown>,
        ): Promise<{ transaction: { id: string; tradeGroupId: string | null } }> => {
          repairDeposits.push(input);
          return { transaction: { id: ledgerTransactionId, tradeGroupId: null } };
        },
      } as unknown as LedgerService,
      notificationService,
      audit,
    );
  }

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
      notificationService,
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

  it('keeps CHAIN_UNKNOWN while the wallet has a pending transaction', async () => {
    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, landedHash));
    await created.db.delete(indexedTransactions).where(eq(indexedTransactions.txHash, landedHash));
    await created.db
      .update(swapOrders)
      .set({ builtAt: new Date(Date.now() - 10 * 60_000) })
      .where(eq(swapOrders.id, orderId));
    pendingNonce = 8;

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

  it('repairs a negative USDC balance from a missing on-chain inflow', async () => {
    const inflowHash = `0x${'e'.repeat(64)}`;
    await created.db
      .update(swapOrders)
      .set({
        status: 'CONFIRMED',
        errors: ['SWAP_ACCOUNTING_NEGATIVE_BALANCE'],
        reconciliationState: 'REPAIRING',
        updatedAt: new Date(),
      })
      .where(eq(swapOrders.id, orderId));
    await created.db.insert(indexedTransfers).values({
      chain: 'bsc',
      eventKey: `bsc:${inflowHash}:0`,
      txHash: inflowHash,
      logIndex: 0,
      blockNumber: 990,
      fromAddress: other,
      toAddress: wallet,
      assetAddress: tokenIn,
      amount: '63979386024386490174',
    });

    const repairTracking = {
      accountConfirmedOrder: async () => {
        if (repairDeposits.length === 0) return;
        await created.db
          .update(swapOrders)
          .set({
            accountingTransactionId: ledgerTransactionId,
            reconciliationState: 'DONE',
            updatedAt: new Date(),
          })
          .where(eq(swapOrders.id, orderId));
      },
    } as unknown as SwapTrackingService;

    await makeRepairService(repairTracking).tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);

    expect(row.accountingTransactionId).toBe(ledgerTransactionId);
    expect(row.reconciliationState).toBe('DONE');
    expect(repairDeposits).toHaveLength(1);
    expect(repairDeposits[0]).toMatchObject({
      type: 'deposit',
      amount: '63.979386024386490174',
    });

    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, inflowHash));
  }, 30_000);

  it('does not deposit an inflow that is already in the ledger', async () => {
    const inflowHash = `0x${'9'.repeat(64)}`;
    await created.db
      .update(swapOrders)
      .set({
        status: 'CONFIRMED',
        errors: ['SWAP_ACCOUNTING_NEGATIVE_BALANCE'],
        reconciliationState: 'REPAIRING',
        updatedAt: new Date(),
      })
      .where(eq(swapOrders.id, orderId));
    await created.db.insert(indexedTransfers).values({
      chain: 'bsc',
      eventKey: `bsc:${inflowHash}:0`,
      txHash: inflowHash,
      logIndex: 0,
      blockNumber: 990,
      fromAddress: other,
      toAddress: wallet,
      assetAddress: tokenIn,
      amount: '1000000000000000000',
    });
    await created.db.insert(transactions).values({
      userId,
      type: 'deposit',
      subtype: 'deposit',
      source: 'onchain',
      sourceId: inflowHash,
      occurredAt: new Date(),
    });

    await makeRepairService({
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService).tick();

    expect(repairDeposits).toHaveLength(0);

    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, inflowHash));
    await created.db.delete(transactions).where(eq(transactions.sourceId, inflowHash));
  }, 30_000);

  it('escalates a non-cash missing inflow instead of inventing a basis', async () => {
    const inflowHash = `0x${'f'.repeat(64)}`;
    await created.db
      .update(swapOrders)
      .set({
        status: 'CONFIRMED',
        errors: ['SWAP_ACCOUNTING_NEGATIVE_BALANCE'],
        reconciliationState: 'REPAIRING',
        updatedAt: new Date(),
      })
      .where(eq(swapOrders.id, orderId));
    await created.db.insert(indexedTransfers).values({
      chain: 'bsc',
      eventKey: `bsc:${inflowHash}:0`,
      txHash: inflowHash,
      logIndex: 0,
      blockNumber: 990,
      fromAddress: other,
      toAddress: wallet,
      assetAddress: tokenIn,
      amount: '1000000000000000000',
    });

    const noopTracking = {
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService;

    await makeRepairService(noopTracking, false).tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);

    expect(row.reconciliationState).toBe('ACTION_REQUIRED');
    expect(repairDeposits).toHaveLength(0);

    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, inflowHash));
  }, 30_000);

  it('blocks on another order and reopens it when the blocker is accounted', async () => {
    const inflowHash = `0x${'1'.repeat(64)}`;
    await created.db
      .update(swapOrders)
      .set({
        status: 'CONFIRMED',
        errors: ['SWAP_ACCOUNTING_NEGATIVE_BALANCE'],
        reconciliationState: 'REPAIRING',
        updatedAt: new Date(),
      })
      .where(eq(swapOrders.id, orderId));
    await created.db.insert(indexedTransfers).values({
      chain: 'bsc',
      eventKey: `bsc:${inflowHash}:0`,
      txHash: inflowHash,
      logIndex: 0,
      blockNumber: 990,
      fromAddress: other,
      toAddress: wallet,
      assetAddress: tokenIn,
      amount: '1000000000000000000',
    });
    const [blocker] = await created.db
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
        amountOut: '2.000000000000000000',
        minOut: '1.900000000000000000',
        slippageBps: 50,
        routeSummary: {},
        quoteExpiresAt: new Date(Date.now() + 60_000),
        txHash: inflowHash,
        status: 'CONFIRMED',
        reconciliationState: 'PENDING',
      })
      .returning();

    const repairTracking = {
      accountConfirmedOrder: async () => {
        if (repairDeposits.length === 0) return;
        await created.db
          .update(swapOrders)
          .set({
            accountingTransactionId: ledgerTransactionId,
            reconciliationState: 'DONE',
            updatedAt: new Date(),
          })
          .where(eq(swapOrders.id, orderId));
      },
    } as unknown as SwapTrackingService;
    const repairs = makeRepairService(repairTracking);

    await repairs.tick();

    const [blocked] = await created.db
      .select()
      .from(swapAccountingRepairs)
      .where(eq(swapAccountingRepairs.orderId, orderId))
      .limit(1);
    expect(blocked.status).toBe('BLOCKED');
    expect(blocked.blockedByOrderId).toBe(blocker.id);

    await created.db
      .update(swapOrders)
      .set({
        accountingTransactionId: ledgerTransactionId,
        reconciliationState: 'DONE',
        updatedAt: new Date(),
      })
      .where(eq(swapOrders.id, blocker.id));
    await created.db
      .update(swapAccountingRepairs)
      .set({ nextAttemptAt: new Date(Date.now() - 1000) })
      .where(eq(swapAccountingRepairs.orderId, orderId));

    await repairs.tick();

    const [done] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(done.reconciliationState).toBe('DONE');
    expect(repairDeposits).toHaveLength(1);

    await created.db.delete(indexedTransfers).where(eq(indexedTransfers.txHash, inflowHash));
  }, 30_000);

  it('resolves an action-required order by rejecting it', async () => {
    await created.db
      .update(swapOrders)
      .set({ reconciliationState: 'ACTION_REQUIRED' })
      .where(eq(swapOrders.id, orderId));

    const service = makeSwapService({
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService);
    const auth = { user: { id: userId } } as AuthContext;

    await service.resolve(auth, orderId, { action: 'reject' }, {});

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.status).toBe('FAILED');
    expect(row.reconciliationState).toBe('FAILED');
  }, 30_000);

  it('links a manual transaction and marks the order manually settled', async () => {
    await created.db
      .update(swapOrders)
      .set({ reconciliationState: 'ACTION_REQUIRED' })
      .where(eq(swapOrders.id, orderId));

    const service = makeSwapService({
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService);
    const auth = { user: { id: userId } } as AuthContext;

    await service.resolve(
      auth,
      orderId,
      { action: 'manual', transactionId: ledgerTransactionId },
      {},
    );

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.reconciliationState).toBe('MANUALLY_SETTLED');
    expect(row.accountingTransactionId).toBe(ledgerTransactionId);
    expect(row.manualTransactionId).toBe(ledgerTransactionId);
  }, 30_000);

  it('confirms an action-required order from a reviewed candidate hash', async () => {
    await created.db
      .update(swapOrders)
      .set({ reconciliationState: 'ACTION_REQUIRED' })
      .where(eq(swapOrders.id, orderId));

    let reviewed = 0;
    const tracking = {
      confirmFromEvidence: async (id: string, evidence: MatchEvidence) => {
        reviewed += 1;
        const [row] = await created.db
          .update(swapOrders)
          .set({
            status: 'CONFIRMED',
            txHash: evidence.txHash,
            blockNumber: evidence.blockNumber,
            reconciliationState: 'ACCOUNTING',
            updatedAt: new Date(),
          })
          .where(eq(swapOrders.id, id))
          .returning();
        return row ?? null;
      },
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService;
    const service = makeSwapService(tracking);
    const auth = { user: { id: userId } } as AuthContext;

    await service.resolve(auth, orderId, { action: 'confirm', txHash: landedHash }, {});

    expect(reviewed).toBe(1);
    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.status).toBe('CONFIRMED');
    expect(row.reconciliationState).toBe('ACCOUNTING');
  }, 30_000);

  it('creates one notification per stable key and exposes reconciliation status', async () => {
    const service = new NotificationsService(created.db);
    const input = {
      userId,
      type: 'swap.accounted',
      title: 'Сделка учтена',
      body: 'USDC → BASED',
      href: '/trading',
      payload: { key: `${orderId}:swap.accounted` },
    };

    const first = await service.createOnce(input);
    const second = await service.createOnce(input);
    expect(second.id).toBe(first.id);

    const rows = await created.db
      .select()
      .from(notificationsTable)
      .where(
        and(eq(notificationsTable.userId, userId), eq(notificationsTable.type, 'swap.accounted')),
      );
    expect(rows).toHaveLength(1);

    const swapService = makeSwapService({
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService);
    const detail = await swapService.get(userId, orderId);
    expect(detail.reconciliationState).toBe('PENDING');
    expect(detail.reconciliationCheckedAt).toBeNull();
    expect(detail.matchedBy).toBeNull();
  }, 30_000);

  it('does not mutate orders or notify while dry-run is enabled', async () => {
    env.SWAP_RECONCILER_DRY_RUN = true;

    await reconciler.tick();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.status).toBe('FAILED');
    expect(row.reconciliationState).toBe('PENDING');
    expect(row.reconciliationCheckedAt).toBeNull();
    expect(confirmCalls).toBe(0);
    expect(notifications).toHaveLength(0);
  }, 30_000);

  it('keeps CHAIN_UNKNOWN when the indexer is fresh but behind the order window', async () => {
    await created.db
      .update(watchedAddresses)
      .set({ lastIndexedBlock: 900, lastIndexedAt: new Date() })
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

  it('does not revisit a NOT_FOUND order older than the 24 h window', async () => {
    await created.db
      .update(swapOrders)
      .set({
        reconciliationState: 'NOT_FOUND',
        reconciliationCheckedAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
      })
      .where(eq(swapOrders.id, orderId));

    await reconciler.tick();

    expect(confirmCalls).toBe(0);
  }, 30_000);

  it('refuses manual settlement of an already-accounted reorg order', async () => {
    await created.db
      .update(swapOrders)
      .set({
        status: 'CONFIRMED',
        reconciliationState: 'ACTION_REQUIRED',
        accountingTransactionId: ledgerTransactionId,
      })
      .where(eq(swapOrders.id, orderId));

    const service = makeSwapService({
      accountConfirmedOrder: async () => undefined,
    } as unknown as SwapTrackingService);
    const auth = { user: { id: userId } } as AuthContext;

    await expect(
      service.resolve(auth, orderId, { action: 'manual', transactionId: ledgerTransactionId }, {}),
    ).rejects.toThrow();

    const [row] = await created.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);
    expect(row.reconciliationState).toBe('ACTION_REQUIRED');
    expect(row.accountingTransactionId).toBe(ledgerTransactionId);
  }, 30_000);
});
