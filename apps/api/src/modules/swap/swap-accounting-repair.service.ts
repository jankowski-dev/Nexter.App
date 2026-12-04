import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import {
  indexedTransfers,
  swapAccountingRepairs,
  swapEvents,
  swapOrders,
  type Database,
  type SwapOrder,
} from '@nexter/db';
import type { Pool, PoolClient } from 'pg';
import { AuditService } from '../../shared/audit/audit.service';
import { env } from '../../shared/config/env';
import { DB, DB_POOL } from '../../shared/db/db.module';
import { Decimal } from '../../shared/money/decimal';
import { AccountsService } from '../accounting/accounts.service';
import { AssetsService } from '../accounting/assets.service';
import { LedgerService } from '../accounting/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EvmRpcService } from './evm-rpc.service';
import { getSwapToken } from './token-registry';
import { SwapTrackingService } from './swap-tracking.service';

const BACKOFF_SECONDS = [1, 5, 15, 60, 300, 900, 3600, 21_600];
const MAX_ATTEMPTS = 12;
const REPAIR_LOCK_KEY = 'nexter:swap-accounting-repair';

@Injectable()
export class SwapAccountingRepairService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SwapAccountingRepairService.name);
  private readonly blockedBy = new Map<string, string>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DB_POOL) private readonly pool: Pool,
    private readonly rpc: EvmRpcService,
    private readonly tracking: SwapTrackingService,
    private readonly accounts: AccountsService,
    private readonly assets: AssetsService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  onApplicationBootstrap(): void {
    if (env.NODE_ENV === 'test' || !env.SWAP_REPAIR_ENABLED) return;

    this.timer = setInterval(
      () => {
        void this.tick();
      },
      Math.max(5, env.SWAP_RECONCILER_INTERVAL_SECONDS) * 1000,
    );
    this.timer.unref();
    this.logger.log('Swap accounting repair worker started');
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async enqueue(orderId: string, errorCode: string, blockedByOrderId?: string): Promise<void> {
    await this.db
      .insert(swapAccountingRepairs)
      .values({
        orderId,
        status: 'PENDING',
        lastError: errorCode,
        nextAttemptAt: new Date(),
        blockedByOrderId: blockedByOrderId ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: swapAccountingRepairs.orderId,
        set: {
          status: 'PENDING',
          nextAttemptAt: new Date(),
          lastError: errorCode,
          blockedByOrderId: blockedByOrderId ?? null,
          updatedAt: new Date(),
        },
      });
  }

  async tick(): Promise<void> {
    if (this.running || !env.SWAP_REPAIR_ENABLED) return;
    this.running = true;
    let client: PoolClient | null = null;
    let locked = false;
    let destroyConnection = false;

    try {
      client = await this.pool.connect();
      const lease = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock(hashtext($1)::bigint) as locked',
        [REPAIR_LOCK_KEY],
      );
      locked = lease.rows[0]?.locked === true;
      if (!locked) return;

      await this.reopenDependents();
      await this.ensureRows();

      const due = await this.db
        .select({ repair: swapAccountingRepairs, order: swapOrders })
        .from(swapAccountingRepairs)
        .innerJoin(swapOrders, eq(swapAccountingRepairs.orderId, swapOrders.id))
        .where(
          and(
            inArray(swapAccountingRepairs.status, ['PENDING', 'REPAIRING']),
            lte(swapAccountingRepairs.nextAttemptAt, new Date()),
            isNull(swapOrders.accountingTransactionId),
            eq(swapOrders.status, 'CONFIRMED'),
          ),
        )
        .orderBy(asc(swapAccountingRepairs.nextAttemptAt))
        .limit(20);

      for (const row of due) {
        await this.repair(row.repair, row.order);
      }
    } catch (error) {
      this.logger.warn(
        `Swap accounting repair tick failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    } finally {
      if (client) {
        if (locked) {
          try {
            await client.query('select pg_advisory_unlock(hashtext($1)::bigint)', [
              REPAIR_LOCK_KEY,
            ]);
          } catch (error) {
            destroyConnection = true;
            this.logger.warn(
              `Swap repair advisory unlock failed: ${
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

  private async reopenDependents(): Promise<void> {
    await this.db
      .update(swapAccountingRepairs)
      .set({
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: new Date(),
        blockedByOrderId: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          inArray(swapAccountingRepairs.status, ['BLOCKED', 'ACTION_REQUIRED']),
          sql`${swapAccountingRepairs.blockedByOrderId} in (
            select id from swap_orders
            where reconciliation_state = 'DONE' or accounting_transaction_id is not null
          )`,
        ),
      );
  }

  private async ensureRows(): Promise<void> {
    const orders = await this.db
      .select()
      .from(swapOrders)
      .where(
        and(
          eq(swapOrders.status, 'CONFIRMED'),
          isNull(swapOrders.accountingTransactionId),
          sql`jsonb_array_length(${swapOrders.errors}) > 0`,
          ne(swapOrders.reconciliationState, 'ACTION_REQUIRED'),
          ne(swapOrders.reconciliationState, 'MANUALLY_SETTLED'),
        ),
      )
      .limit(50);

    for (const order of orders) {
      const error =
        order.errors.find((item) => item.startsWith('SWAP_ACCOUNTING_')) ??
        'SWAP_ACCOUNTING_FAILED';
      await this.db
        .insert(swapAccountingRepairs)
        .values({
          orderId: order.id,
          status: 'PENDING',
          lastError: error,
          nextAttemptAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoNothing({ target: swapAccountingRepairs.orderId });
    }
  }

  private async repair(
    repair: typeof swapAccountingRepairs.$inferSelect,
    order: SwapOrder,
  ): Promise<void> {
    const attempts = repair.attempts + 1;
    await this.db
      .update(swapAccountingRepairs)
      .set({ attempts, lastAttemptAt: new Date(), updatedAt: new Date() })
      .where(eq(swapAccountingRepairs.id, repair.id));

    await this.db.transaction(async (tx) => {
      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'repair_attempt',
        payload: { attempt: attempts, error: repair.lastError },
      });
      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.accounting_repair_attempt',
          entityType: 'swap_order',
          entityId: order.id,
          after: { attempt: attempts, error: repair.lastError },
        },
        { executor: tx, strict: true },
      );
    });

    await this.tracking.accountConfirmedOrder(order.id);
    const [afterAttempt] = await this.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, order.id))
      .limit(1);

    if (afterAttempt?.accountingTransactionId) {
      await this.finish(repair.id, order);
      return;
    }

    const negative = afterAttempt?.errors.some(
      (error) => error === 'SWAP_ACCOUNTING_NEGATIVE_BALANCE',
    );

    if (negative && attempts <= MAX_ATTEMPTS) {
      const repaired = await this.repairMissingInflow(order);

      if (repaired === 'already_deposited') {
        await this.db
          .update(swapAccountingRepairs)
          .set({
            status: 'PENDING',
            nextAttemptAt: this.nextAttempt(attempts),
            lastError: 'deposit_already_recorded_waiting_for_accounting',
            updatedAt: new Date(),
          })
          .where(eq(swapAccountingRepairs.id, repair.id));
        return;
      }

      if (repaired === 'blocked') {
        await this.db
          .update(swapAccountingRepairs)
          .set({
            status: 'BLOCKED',
            blockedByOrderId: this.blockedBy.get(order.id) ?? null,
            nextAttemptAt: this.nextAttempt(attempts),
            updatedAt: new Date(),
          })
          .where(eq(swapAccountingRepairs.id, repair.id));
        return;
      }

      if (repaired === 'deposited') {
        await this.tracking.accountConfirmedOrder(order.id);
        const [afterDeposit] = await this.db
          .select()
          .from(swapOrders)
          .where(eq(swapOrders.id, order.id))
          .limit(1);

        if (afterDeposit?.accountingTransactionId) {
          await this.finish(repair.id, order);
          return;
        }
      }

      if (repaired === 'action_required') {
        await this.escalate(repair.id, order, 'missing_inflow_not_cash_equivalent');
        return;
      }
    }

    if (attempts >= MAX_ATTEMPTS) {
      await this.escalate(repair.id, order, afterAttempt?.errors[0] ?? 'repair_exhausted');
      return;
    }

    await this.db
      .update(swapAccountingRepairs)
      .set({
        status: 'PENDING',
        nextAttemptAt: this.nextAttempt(attempts),
        lastError: afterAttempt?.errors[0] ?? repair.lastError,
        updatedAt: new Date(),
      })
      .where(eq(swapAccountingRepairs.id, repair.id));

    await this.db
      .update(swapOrders)
      .set({ reconciliationState: 'REPAIRING', updatedAt: new Date() })
      .where(eq(swapOrders.id, order.id));
  }

  private async repairMissingInflow(
    order: SwapOrder,
  ): Promise<'deposited' | 'blocked' | 'action_required' | 'already_deposited' | 'none'> {
    const token = getSwapToken(order.chain, order.tokenIn);

    if (!token || token.native || !order.walletAddress) return 'none';

    const [existingDeposit] = await this.db
      .select({ id: swapEvents.id })
      .from(swapEvents)
      .where(and(eq(swapEvents.orderId, order.id), eq(swapEvents.type, 'repair_deposit')))
      .limit(1);

    if (existingDeposit) return 'already_deposited';

    const candidate = await this.db
      .select()
      .from(indexedTransfers)
      .where(
        and(
          eq(indexedTransfers.chain, order.chain),
          eq(indexedTransfers.toAddress, order.walletAddress.toLowerCase()),
          eq(indexedTransfers.assetAddress, token.address.toLowerCase()),
          gte(indexedTransfers.blockNumber, order.builtBlockNumber ?? 0),
          lte(indexedTransfers.blockNumber, order.blockNumber ?? 2_147_483_647),
          sql`not exists (
            select 1 from transactions t
            where t.source_id = ${indexedTransfers.txHash}
               or t.source_id = ${indexedTransfers.eventKey}
          )`,
        ),
      )
      .orderBy(asc(indexedTransfers.blockNumber))
      .limit(1);

    const inflow = candidate[0];

    if (!inflow) return 'none';

    const [blocker] = await this.db
      .select({ id: swapOrders.id })
      .from(swapOrders)
      .where(
        and(
          eq(swapOrders.chain, order.chain),
          eq(swapOrders.txHash, inflow.txHash),
          isNull(swapOrders.accountingTransactionId),
          ne(swapOrders.id, order.id),
        ),
      )
      .limit(1);

    if (blocker) {
      this.blockedBy.set(order.id, blocker.id);
      return 'blocked';
    }

    const asset = await this.assets.ensureForSwapToken(order.chain, token, this.db, order.userId);

    if (!asset.isCashEquivalent) return 'action_required';

    const wallets = await this.accounts.walletsForChain(order.userId, order.chain);
    const account =
      order.accountId !== null
        ? await this.accounts.requireWalletForChain(order.userId, order.accountId, order.chain)
        : wallets[0];

    if (!account) return 'action_required';

    const amount = new Decimal(inflow.amount)
      .div(new Decimal(10).pow(token.decimals))
      .toFixed(token.decimals);
    const block = await this.rpc.getBlock(order.chain, inflow.blockNumber);
    const occurredAt = block
      ? new Date(block.timestamp * 1000).toISOString()
      : new Date().toISOString();

    await this.ledger.createManual(
      order.userId,
      {
        type: 'deposit',
        accountId: account.id,
        assetId: asset.id,
        amount,
        usdValue: new Decimal(amount).toFixed(8),
        occurredAt,
        notes: `On-chain reconciliation deposit (${inflow.txHash})`,
      },
      { userAgent: 'swap-reconciler' },
      `reconciler:${inflow.eventKey}`,
      { source: 'onchain', sourceId: `reconciler:${inflow.eventKey}` },
    );

    await this.db.transaction(async (tx) => {
      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'repair_deposit',
        payload: { txHash: inflow.txHash, eventKey: inflow.eventKey, amount },
      });
      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.accounting_repaired_deposit',
          entityType: 'swap_order',
          entityId: order.id,
          after: { txHash: inflow.txHash, assetId: asset.id, accountId: account.id, amount },
        },
        { executor: tx, strict: true },
      );
    });

    return 'deposited';
  }

  private async finish(repairId: string, order: SwapOrder): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(swapAccountingRepairs)
        .set({ status: 'DONE', updatedAt: new Date() })
        .where(eq(swapAccountingRepairs.id, repairId));

      await tx
        .update(swapOrders)
        .set({
          reconciliationState: 'DONE',
          reconciliationError: null,
          updatedAt: new Date(),
        })
        .where(eq(swapOrders.id, order.id));

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'repair_done',
        payload: { repairId },
      });
      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.accounting_repair_done',
          entityType: 'swap_order',
          entityId: order.id,
          after: { repairId },
        },
        { executor: tx, strict: true },
      );
    });

    await this.notifications.createOnce({
      userId: order.userId,
      type: 'swap.accounted',
      title: 'Сделка учтена',
      body: `${order.tokenInSymbol} → ${order.tokenOutSymbol}`,
      href: '/portfolio#orders',
      payload: { key: `${order.id}:swap.accounted`, orderId: order.id },
    });
  }

  private async escalate(repairId: string, order: SwapOrder, error: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(swapAccountingRepairs)
        .set({ status: 'ACTION_REQUIRED', lastError: error, updatedAt: new Date() })
        .where(eq(swapAccountingRepairs.id, repairId));

      await tx
        .update(swapOrders)
        .set({
          reconciliationState: 'ACTION_REQUIRED',
          reconciliationError: error,
          updatedAt: new Date(),
        })
        .where(eq(swapOrders.id, order.id));

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'repair_failed',
        payload: { repairId, error },
      });
      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.accounting_repair_failed',
          entityType: 'swap_order',
          entityId: order.id,
          after: { repairId, error },
        },
        { executor: tx, strict: true },
      );
    });

    await this.notifications.createOnce({
      userId: order.userId,
      type: 'swap.action_required',
      title: 'Сделка исполнена, но учёт требует проверки',
      body: error,
      href: '/portfolio#orders',
      payload: { key: `${order.id}:swap.action_required`, orderId: order.id },
    });
  }

  private nextAttempt(attempts: number): Date {
    const seconds = BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)];
    return new Date(Date.now() + seconds * 1000);
  }
}
