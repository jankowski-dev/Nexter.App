import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { postings, settings as settingsTable, transactions, type Database } from '@nexter/db';
import type {
  ManualTransactionRequest,
  ManualTransactionResponse,
  Transaction as TransactionContract,
  TransactionsListQuery,
  TransactionsPageResponse,
  WriteoffTransactionRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { Decimal, amountString, usdString } from '../../shared/money/decimal';
import { TradingNotificationsService } from '../notifications/trading-notifications.service';
import { AccountingBootstrapService } from './accounting-bootstrap.service';
import { AccountsService } from './accounts.service';
import { AssetsService } from './assets.service';
import { FifoService } from './fifo.service';
import { autoWriteOffDustAfterSale } from './ledger.dust';
import { applyLotWork, buildTradeEntry } from './ledger.fifo';
import {
  assertBalanced,
  assertNonNegative,
  buildNonTradeEntry,
  insertManualTransaction,
  insertTradeDetail,
  type ManualEntryContext,
} from './ledger.postings';
import { getTransaction, listTransactions, toTransactionContract } from './ledger.reporting';
import { notifyClosedGroups, shouldNotifyClosedGroups } from './ledger.trade-groups';
import type { LedgerMeta, LedgerSourceOverride, ManualEntryState } from './ledger.types';
import { PricingService } from './pricing.service';
import { TradeIntentService } from './trade-intent.service';
import { TradePolicyService } from './trade-policy.service';

export type { LedgerMeta, LedgerSourceOverride } from './ledger.types';
export { shouldNotifyClosedGroups } from './ledger.trade-groups';

@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly bootstrap: AccountingBootstrapService,
    private readonly accounts: AccountsService,
    private readonly assets: AssetsService,
    private readonly fifo: FifoService,
    private readonly pricing: PricingService,
    private readonly audit: AuditService,
    private readonly policy: TradePolicyService,
    private readonly intents: TradeIntentService,
    private readonly tradingNotifications: TradingNotificationsService,
  ) {}

  async createManual(
    userId: string,
    input: ManualTransactionRequest | WriteoffTransactionRequest,
    meta: LedgerMeta,
    idempotencyKey?: string,
    sourceOverride?: LedgerSourceOverride,
    options: { allowAboveDust?: boolean } = {},
  ): Promise<ManualTransactionResponse> {
    await this.bootstrap.ensureDefaults(userId);
    const key = idempotencyKey?.trim() || undefined;
    const source = sourceOverride?.source ?? 'manual';
    const sourceId = sourceOverride?.sourceId ?? key;
    const intent = this.intents.create({
      channel: 'manual',
      kind: input.type,
      source: meta.tradeSource,
      intentId: meta.intentId ?? key,
    });

    const result = await this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`accounting:${userId}`})::bigint)`,
      );

      if (sourceId) {
        const [existing] = await tx
          .select()
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, userId),
              eq(transactions.source, source),
              eq(transactions.sourceId, sourceId),
            ),
          )
          .limit(1);

        if (existing) {
          const existingPostings = await tx
            .select()
            .from(postings)
            .where(eq(postings.transactionId, existing.id));

          return { transaction: existing, postings: existingPostings, replayed: true };
        }
      }

      const [settings] = await tx
        .select()
        .from(settingsTable)
        .where(eq(settingsTable.userId, userId))
        .limit(1);

      const includeGas = settings?.includeGasInCostBasis ?? true;
      const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
      const notes =
        input.type === 'adjustment' || input.type === 'writeoff'
          ? input.reason
          : (input.notes ?? null);

      const external = await this.accounts.systemAccount(userId, 'external', tx);
      const state: ManualEntryState = {
        drafts: [],
        work: [],
        feesUsd: new Decimal(0),
        tradeGroupId: null,
        tradeDetail: null,
      };
      const entryContext: ManualEntryContext = {
        userId,
        tx,
        accounts: this.accounts,
        assets: this.assets,
        policy: this.policy,
        includeGas,
        occurredAt,
        sourceOverride,
        externalAccountId: external.id,
        allowAboveDust: options.allowAboveDust ?? false,
        state,
      };

      if (input.type === 'buy' || input.type === 'sell' || input.type === 'swap') {
        await buildTradeEntry(entryContext, input);
      } else {
        await buildNonTradeEntry(entryContext, input);
      }

      assertBalanced(state.drafts);
      await assertNonNegative(this.accounts, userId, state.drafts, tx);

      const type =
        input.type === 'buy' || input.type === 'sell' || input.type === 'swap'
          ? 'trade'
          : input.type === 'writeoff'
            ? 'adjustment'
            : input.type;
      const subtype = input.type === 'writeoff' ? 'adjustment' : input.type;

      const { transaction, insertedPostings } = await insertManualTransaction(
        tx,
        {
          userId,
          type,
          subtype,
          source,
          sourceId: sourceId ?? null,
          tradeGroupId: state.tradeGroupId,
          occurredAt,
          notes,
          feesUsd: usdString(state.feesUsd),
        },
        state.drafts,
      );

      await applyLotWork(this.fifo, userId, state.work, occurredAt, transaction.id, tx);

      if (state.tradeDetail && state.tradeDetail.groupId) {
        await insertTradeDetail(tx, transaction.id, state.tradeDetail);
      }

      await this.audit.log(
        {
          userId,
          action: 'accounting.transaction_created',
          entityType: 'transaction',
          entityId: transaction.id,
          after: {
            type,
            subtype,
            source,
            sourceId: sourceId ?? null,
            ...this.intents.audit(intent),
            occurredAt: occurredAt.toISOString(),
            feesUsd: usdString(state.feesUsd),
            reason: input.type === 'adjustment' || input.type === 'writeoff' ? input.reason : null,
            postings: state.drafts.map((draft) => ({
              accountId: draft.accountId,
              assetId: draft.assetId,
              amount: amountString(draft.amount),
              usdValue: usdString(draft.usdValue),
            })),
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return { transaction, postings: insertedPostings, replayed: false };
    });

    const closedGroupIds =
      input.type === 'sell'
        ? input.tradeGroupId
          ? [input.tradeGroupId]
          : []
        : input.type === 'swap'
          ? (input.closeGroupIds ?? [])
          : [];
    if (shouldNotifyClosedGroups(result.replayed, closedGroupIds)) {
      try {
        await notifyClosedGroups(
          this.db,
          this.tradingNotifications,
          userId,
          result.transaction.id,
          closedGroupIds,
        );
      } catch (error) {
        this.logger.warn(
          `Closed-trade notification failed for ${userId}: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }
    }

    if (input.type === 'sell' || input.type === 'swap') {
      await autoWriteOffDustAfterSale(
        {
          db: this.db,
          pricing: this.pricing,
          logger: this.logger,
          createManual: (targetUserId, writeoffInput, writeoffMeta, idempotencyKey, source) =>
            this.createManual(targetUserId, writeoffInput, writeoffMeta, idempotencyKey, source),
        },
        userId,
        result.transaction.id,
        meta,
      );
    }

    return {
      transaction: toTransactionContract(result.transaction, result.postings),
    };
  }

  /**
   * Owner-only repair path for a remainder created by a bad historical import.
   * It is intentionally not exposed through the public dust write-off route.
   * The reason is mandatory, the transaction is audited and the FIFO cost is
   * realized as a loss against the equity account.
   */
  async writeOffRemainder(
    userId: string,
    input: WriteoffTransactionRequest,
    meta: LedgerMeta,
    idempotencyKey?: string,
  ): Promise<ManualTransactionResponse> {
    return this.createManual(userId, input, meta, idempotencyKey, undefined, {
      allowAboveDust: true,
    });
  }

  async list(userId: string, query: TransactionsListQuery): Promise<TransactionsPageResponse> {
    return listTransactions(this.db, userId, query);
  }

  async get(userId: string, transactionId: string): Promise<TransactionContract> {
    return getTransaction(this.db, userId, transactionId);
  }
}
