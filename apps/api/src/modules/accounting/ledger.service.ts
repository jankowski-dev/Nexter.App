import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, ilike, inArray, lt, lte, or, sql } from 'drizzle-orm';
import {
  accounts,
  assets,
  lotConsumptions,
  lots,
  postings,
  settings as settingsTable,
  tradeDetails,
  tradeGroups,
  transactions,
  type Asset,
  type Database,
  type DbExecutor,
  type Transaction,
  type TransactionSource,
} from '@nexter/db';
import type {
  ManualTransactionRequest,
  ManualTransactionResponse,
  WriteoffTransactionRequest,
  Posting as PostingContract,
  Transaction as TransactionContract,
  TransactionsListQuery,
  TransactionsPageResponse,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { TradingNotificationsService } from '../notifications/trading-notifications.service';
import {
  AMOUNT_SCALE,
  USD_SCALE,
  Decimal,
  amountString,
  decimal,
  usdString,
} from '../../shared/money/decimal';
import { decodeCursor, encodeCursor, isUuid, makePage } from '../../shared/pagination/cursor';
import { AccountingBootstrapService } from './accounting-bootstrap.service';
import { AccountsService } from './accounts.service';
import { AssetsService } from './assets.service';
import { FifoService } from './fifo.service';
import { DUST_WRITE_OFF_MAX_RATIO, DUST_WRITE_OFF_MAX_USD, dustStatus } from './dust-policy';
import { PricingService } from './pricing.service';
import { TradeIntentService } from './trade-intent.service';
import { TradePolicyService } from './trade-policy.service';

interface PostingDraft {
  accountId: string;
  assetId: string;
  amount: Decimal;
  usdValue: Decimal;
}

type LotWork =
  | {
      kind: 'acquire';
      asset: Asset;
      amount: Decimal;
      costBasisUsd: Decimal;
      groupId: string | null;
    }
  | {
      kind: 'consume';
      asset: Asset;
      amount: Decimal;
      proceedsUsd: Decimal;
      feeUsd: Decimal;
      realize: boolean;
      groupIds?: string[];
    };

export interface LedgerMeta {
  ip?: string;
  userAgent?: string;
  intentId?: string;
  tradeSource?: string;
}

export interface LedgerSourceOverride {
  source: TransactionSource;
  sourceId: string;
}

export function shouldNotifyClosedGroups(replayed: boolean, groupIds: string[]): boolean {
  return !replayed && groupIds.length > 0;
}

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
      const drafts: PostingDraft[] = [];
      const work: LotWork[] = [];
      let feesUsd = new Decimal(0);
      let tradeGroupId: string | null = null;
      let tradeDetail: {
        groupId: string;
        referencePriceUsd: Decimal | null;
        executionCostUsd: Decimal | null;
      } | null = null;

      const toUsd = (value: Decimal): Decimal => new Decimal(usdString(value));

      const assertAmount = (asset: Asset, amount: Decimal, label: string): void => {
        if (amount.decimalPlaces() > asset.decimals) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: `${label} supports at most ${asset.decimals} decimal places for ${asset.symbol}`,
            details: { assetId: asset.id, decimals: asset.decimals },
          });
        }
      };

      const add = (accountId: string, assetId: string, amount: Decimal, usdValue: Decimal) => {
        drafts.push({ accountId, assetId, amount, usdValue });
      };

      const resolveUsd = (
        asset: Asset,
        amount: Decimal,
        provided: string | undefined,
        label: string,
      ): Decimal => {
        if (asset.isCashEquivalent) {
          const derived = toUsd(amount);

          if (derived.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: `${label} must be positive`,
            });
          }

          if (provided !== undefined && !toUsd(decimal(provided)).eq(derived)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: `${label} must equal the cash amount for ${asset.symbol}`,
              details: { assetId: asset.id, expected: derived.toFixed(8) },
            });
          }

          return derived;
        }

        if (provided !== undefined) {
          const value = decimal(provided);

          if (value.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: `${label} must be positive`,
            });
          }

          return value;
        }

        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `${label} is required for a non-cash asset`,
          details: { assetId: asset.id, symbol: asset.symbol },
        });
      };

      const resolveFee = async (
        feeAssetId: string | undefined,
        feeAmount: string | undefined,
        feeUsdValue: string | undefined,
      ): Promise<{ asset: Asset; amount: Decimal; usd: Decimal } | null> => {
        if (!feeAssetId && !feeAmount) {
          if (feeUsdValue !== undefined) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'feeUsdValue requires feeAssetId and feeAmount',
            });
          }

          return null;
        }

        if (!feeAssetId || !feeAmount) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: 'feeAssetId and feeAmount must be provided together',
          });
        }

        const feeAsset = await this.assets.require(feeAssetId, tx);
        const amount = decimal(feeAmount);

        if (amount.lte(0)) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: 'feeAmount must be positive',
          });
        }

        assertAmount(feeAsset, amount, 'feeAmount');
        const usd = resolveUsd(feeAsset, amount, feeUsdValue, 'feeUsdValue');

        if (usd.lte(0)) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: 'feeUsdValue must be positive',
          });
        }

        return { asset: feeAsset, amount, usd };
      };

      const external = await this.accounts.systemAccount(userId, 'external', tx);

      const addExternal = (assetId: string, amount: Decimal, usdValue: Decimal) => {
        drafts.push({ accountId: external.id, assetId, amount, usdValue });
      };

      const addFeePostings = (
        accountId: string,
        fee: { asset: Asset; amount: Decimal; usd: Decimal } | null,
      ): void => {
        if (!fee) return;

        if (fee.amount.lte(0) || fee.usd.lte(0)) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: 'Fee amount and value must be positive',
          });
        }

        add(accountId, fee.asset.id, fee.amount.negated(), fee.usd.negated());
        addExternal(fee.asset.id, fee.amount, fee.usd);
      };

      switch (input.type) {
        case 'buy': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const base = await this.assets.require(input.assetId, tx);
          const quote = await this.assets.require(input.quoteAssetId, tx);

          this.policy.assertAccountAssetChain(account, base);
          this.policy.assertAccountAssetChain(account, quote);
          if (!sourceOverride) {
            await this.policy.assertBuyAssetAllowed(userId, base.id, tx);
          }

          if (!quote.isCashEquivalent) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'MVP manual buys require a cash-equivalent quote asset',
            });
          }

          const quoteAmount = decimal(input.quoteAmount);
          const baseAmount = decimal(input.amount);
          assertAmount(base, baseAmount, 'amount');
          assertAmount(quote, quoteAmount, 'quoteAmount');
          const tradeUsd = resolveUsd(quote, quoteAmount, input.usdValue, 'usdValue');

          if (tradeUsd.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'A positive usdValue is required for a trade',
            });
          }

          const fee = await resolveFee(input.feeAssetId, input.feeAmount, input.feeUsdValue);
          const feeCapitalized = !base.isCashEquivalent && includeGas;
          feesUsd = fee && !feeCapitalized ? fee.usd : new Decimal(0);

          add(account.id, base.id, baseAmount, tradeUsd);
          addExternal(base.id, baseAmount.negated(), tradeUsd.negated());
          add(account.id, quote.id, quoteAmount.negated(), tradeUsd.negated());
          addExternal(quote.id, quoteAmount, tradeUsd);
          addFeePostings(account.id, fee);

          if (!base.isCashEquivalent) {
            tradeGroupId = await this.createGroup(userId, base.id, occurredAt, tx, {
              stopLossPct: input.stopLossPct,
              takeProfitPct: input.takeProfitPct,
            });
            work.push({
              kind: 'acquire',
              asset: base,
              amount: baseAmount,
              costBasisUsd: tradeUsd.plus(includeGas && fee ? fee.usd : 0),
              groupId: tradeGroupId,
            });
          }

          if (fee && !fee.asset.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset: fee.asset,
              amount: fee.amount,
              proceedsUsd: new Decimal(0),
              feeUsd: new Decimal(0),
              realize: false,
            });
          }

          tradeDetail = {
            groupId: tradeGroupId ?? '',
            referencePriceUsd: baseAmount.isZero() ? null : tradeUsd.div(baseAmount),
            executionCostUsd: null,
          };
          break;
        }

        case 'sell': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const base = await this.assets.require(input.assetId, tx);
          const proceedsAsset = await this.assets.require(input.proceedsAssetId, tx);

          this.policy.assertAccountAssetChain(account, base);
          this.policy.assertAccountAssetChain(account, proceedsAsset);

          if (!proceedsAsset.isCashEquivalent) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'MVP manual sells require a cash-equivalent proceeds asset',
            });
          }

          const baseAmount = decimal(input.amount);
          const proceedsAmount = decimal(input.proceedsAmount);
          assertAmount(base, baseAmount, 'amount');
          assertAmount(proceedsAsset, proceedsAmount, 'proceedsAmount');

          if (!input.tradeGroupId && !sourceOverride) {
            throw new BadRequestException({
              code: 'TRADE_GROUP_REQUIRED',
              message: 'Select the trade group to sell from',
            });
          }
          if (input.tradeGroupId) {
            await this.policy.assertSellableGroup(
              userId,
              input.tradeGroupId,
              base.id,
              baseAmount,
              tx,
            );
          }

          const proceedsUsd = resolveUsd(proceedsAsset, proceedsAmount, input.usdValue, 'usdValue');

          if (proceedsUsd.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'A positive usdValue is required for a trade',
            });
          }

          const fee = await resolveFee(input.feeAssetId, input.feeAmount, input.feeUsdValue);
          const feeCapitalized = !base.isCashEquivalent && includeGas;
          feesUsd = fee && !feeCapitalized ? fee.usd : new Decimal(0);

          add(account.id, base.id, baseAmount.negated(), proceedsUsd.negated());
          addExternal(base.id, baseAmount, proceedsUsd);
          add(account.id, proceedsAsset.id, proceedsAmount, proceedsUsd);
          addExternal(proceedsAsset.id, proceedsAmount.negated(), proceedsUsd.negated());
          addFeePostings(account.id, fee);

          if (!base.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset: base,
              amount: baseAmount,
              proceedsUsd,
              feeUsd: includeGas && fee ? fee.usd : new Decimal(0),
              realize: true,
              groupIds: input.tradeGroupId ? [input.tradeGroupId] : undefined,
            });
          }

          if (fee && !fee.asset.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset: fee.asset,
              amount: fee.amount,
              proceedsUsd: new Decimal(0),
              feeUsd: new Decimal(0),
              realize: false,
            });
          }

          tradeGroupId = input.tradeGroupId ?? null;
          if (tradeGroupId) {
            const [group] = await tx
              .select()
              .from(tradeGroups)
              .where(
                and(
                  eq(tradeGroups.id, tradeGroupId),
                  eq(tradeGroups.userId, userId),
                  eq(tradeGroups.assetId, base.id),
                ),
              )
              .limit(1);

            if (!group) {
              throw new NotFoundException({
                code: 'NOT_FOUND',
                message: 'Trade group not found for this asset',
              });
            }

            tradeDetail = {
              groupId: tradeGroupId,
              referencePriceUsd: baseAmount.isZero() ? null : proceedsUsd.div(baseAmount),
              executionCostUsd: null,
            };
          }
          break;
        }

        case 'swap': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const tokenIn = await this.assets.require(input.assetInId, tx);
          const tokenOut = await this.assets.require(input.assetOutId, tx);

          if (tokenIn.id === tokenOut.id) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'Swap assets must be different',
            });
          }

          const amountIn = decimal(input.amountIn);
          const amountOut = decimal(input.amountOut);
          assertAmount(tokenIn, amountIn, 'amountIn');
          assertAmount(tokenOut, amountOut, 'amountOut');
          const inUsd = resolveUsd(tokenIn, amountIn, input.usdValueIn, 'usdValueIn');
          const outUsd = resolveUsd(tokenOut, amountOut, input.usdValueOut, 'usdValueOut');

          if (inUsd.lte(0) || outUsd.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'Positive usdValueIn and usdValueOut are required for a swap',
            });
          }

          if (input.closeGroupIds) {
            if (!tokenOut.isCashEquivalent) {
              throw new BadRequestException({
                code: 'SWAP_CLOSE_OUTPUT_NOT_CASH',
                message: 'Closing a position requires a cash-equivalent output asset',
              });
            }

            const closeRows = await tx
              .select({
                id: tradeGroups.id,
                assetId: tradeGroups.assetId,
                status: tradeGroups.status,
                remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
              })
              .from(tradeGroups)
              .leftJoin(lots, eq(lots.tradeGroupId, tradeGroups.id))
              .where(
                and(eq(tradeGroups.userId, userId), inArray(tradeGroups.id, input.closeGroupIds)),
              )
              .groupBy(tradeGroups.id, tradeGroups.assetId, tradeGroups.status);

            if (closeRows.length !== input.closeGroupIds.length) {
              throw new BadRequestException({
                code: 'SWAP_CLOSE_GROUP_NOT_FOUND',
                message: 'One or more close groups were not found',
                details: { closeGroupIds: input.closeGroupIds },
              });
            }

            let closeTotal = new Decimal(0);

            for (const group of closeRows) {
              if (group.assetId !== tokenIn.id) {
                throw new BadRequestException({
                  code: 'SWAP_CLOSE_GROUP_ASSET_MISMATCH',
                  message: 'Close group asset does not match the swap input asset',
                  details: { tradeGroupId: group.id },
                });
              }

              if (group.status === 'closed') {
                throw new BadRequestException({
                  code: 'SWAP_CLOSE_GROUP_CLOSED',
                  message: 'A selected close group is already closed',
                  details: { tradeGroupId: group.id },
                });
              }

              closeTotal = closeTotal.plus(decimal(group.remaining));
            }

            if (closeTotal.lt(amountIn)) {
              throw new BadRequestException({
                code: 'SWAP_CLOSE_AMOUNT_MISMATCH',
                message: 'Swap amount exceeds the remaining amount of the selected close group',
                details: {
                  closeGroupIds: input.closeGroupIds,
                  amountIn: amountIn.toFixed(tokenIn.decimals),
                  closeTotal: closeTotal.toFixed(tokenIn.decimals),
                },
              });
            }
          }

          const fee = await resolveFee(input.feeAssetId, input.feeAmount, input.feeUsdValue);
          const feeCapitalized = !tokenOut.isCashEquivalent && includeGas;
          feesUsd = fee && !feeCapitalized ? fee.usd : new Decimal(0);

          add(account.id, tokenIn.id, amountIn.negated(), inUsd.negated());
          addExternal(tokenIn.id, amountIn, inUsd);
          add(account.id, tokenOut.id, amountOut, outUsd);
          addExternal(tokenOut.id, amountOut.negated(), outUsd.negated());
          addFeePostings(account.id, fee);

          if (!tokenIn.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset: tokenIn,
              amount: amountIn,
              // A swap disposes tokenIn for the value actually received in
              // tokenOut, not the pre-swap input valuation. Using inUsd here
              // overstates the proceeds whenever price/fee makes them differ.
              proceedsUsd: outUsd,
              feeUsd: new Decimal(0),
              realize: true,
              groupIds: input.closeGroupIds,
            });
          }

          if (!tokenOut.isCashEquivalent) {
            tradeGroupId = await this.createGroup(userId, tokenOut.id, occurredAt, tx, {
              stopLossPct: input.stopLossPct,
              takeProfitPct: input.takeProfitPct,
            });
            work.push({
              kind: 'acquire',
              asset: tokenOut,
              amount: amountOut,
              costBasisUsd: inUsd.plus(includeGas && fee ? fee.usd : 0),
              groupId: tradeGroupId,
            });
          }

          if (fee && !fee.asset.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset: fee.asset,
              amount: fee.amount,
              proceedsUsd: new Decimal(0),
              feeUsd: new Decimal(0),
              realize: false,
            });
          }

          tradeDetail = tradeGroupId
            ? {
                groupId: tradeGroupId,
                referencePriceUsd: amountOut.isZero() ? null : outUsd.div(amountOut),
                executionCostUsd: inUsd.minus(outUsd),
              }
            : null;
          break;
        }

        case 'transfer': {
          const from = await this.accounts.requireWallet(userId, input.fromAccountId, tx);
          const to = await this.accounts.requireWallet(userId, input.toAccountId, tx);
          const asset = await this.assets.require(input.assetId, tx);

          if (from.id === to.id) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'Transfer accounts must be different',
            });
          }

          const amount = decimal(input.amount);
          assertAmount(asset, amount, 'amount');
          const transferUsd = resolveUsd(asset, amount, input.usdValue, 'usdValue');

          if (transferUsd.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'A positive usdValue is required for a transfer',
            });
          }

          const fee = await resolveFee(input.feeAssetId, input.feeAmount, input.feeUsdValue);
          feesUsd = fee?.usd ?? new Decimal(0);

          add(from.id, asset.id, amount.negated(), transferUsd.negated());
          add(to.id, asset.id, amount, transferUsd);
          addFeePostings(from.id, fee);

          if (fee && !fee.asset.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset: fee.asset,
              amount: fee.amount,
              proceedsUsd: new Decimal(0),
              feeUsd: new Decimal(0),
              realize: false,
            });
          }
          break;
        }

        case 'deposit': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const asset = await this.assets.require(input.assetId, tx);
          const amount = decimal(input.amount);
          assertAmount(asset, amount, 'amount');
          const usd = resolveUsd(asset, amount, input.usdValue, 'usdValue');

          add(account.id, asset.id, amount, usd);
          addExternal(asset.id, amount.negated(), usd.negated());

          if (!asset.isCashEquivalent) {
            work.push({
              kind: 'acquire',
              asset,
              amount,
              costBasisUsd: usd,
              groupId: null,
            });
          }
          break;
        }

        case 'withdrawal': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const asset = await this.assets.require(input.assetId, tx);
          const amount = decimal(input.amount);
          assertAmount(asset, amount, 'amount');
          const usd = resolveUsd(asset, amount, input.usdValue, 'usdValue');

          add(account.id, asset.id, amount.negated(), usd.negated());
          addExternal(asset.id, amount, usd);

          if (!asset.isCashEquivalent) {
            work.push({
              kind: 'consume',
              asset,
              amount,
              proceedsUsd: usd,
              feeUsd: new Decimal(0),
              realize: true,
            });
          }
          break;
        }

        case 'income': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const asset = await this.assets.require(input.assetId, tx);
          const income = await this.accounts.systemAccount(userId, 'income', tx);
          const amount = decimal(input.amount);
          assertAmount(asset, amount, 'amount');
          const usd = resolveUsd(asset, amount, input.usdValue, 'usdValue');

          add(account.id, asset.id, amount, usd);
          add(income.id, asset.id, amount.negated(), usd.negated());

          if (!asset.isCashEquivalent) {
            work.push({
              kind: 'acquire',
              asset,
              amount,
              costBasisUsd: usd,
              groupId: null,
            });
          }
          break;
        }

        case 'adjustment': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const asset = await this.assets.require(input.assetId, tx);
          const equity = await this.accounts.systemAccount(userId, 'equity', tx);
          const amount = decimal(input.amount);
          assertAmount(asset, amount, 'amount');
          const usd = resolveUsd(asset, amount, input.usdValue, 'usdValue');

          add(account.id, asset.id, amount, usd);
          add(equity.id, asset.id, amount.negated(), usd.negated());

          if (!asset.isCashEquivalent) {
            work.push({
              kind: 'acquire',
              asset,
              amount,
              costBasisUsd: usd,
              groupId: null,
            });
          }
          break;
        }

        case 'writeoff': {
          const account = await this.accounts.requireWallet(userId, input.accountId, tx);
          const asset = await this.assets.require(input.assetId, tx);
          const equity = await this.accounts.systemAccount(userId, 'equity', tx);

          const [group] = await tx
            .select()
            .from(tradeGroups)
            .where(
              and(
                eq(tradeGroups.id, input.tradeGroupId),
                eq(tradeGroups.userId, userId),
                eq(tradeGroups.assetId, asset.id),
              ),
            )
            .limit(1);

          if (!group) {
            throw new NotFoundException({
              code: 'TRADE_GROUP_NOT_FOUND',
              message: 'Trade group not found for this asset',
            });
          }
          if (group.status !== 'open' && group.status !== 'partial') {
            throw new BadRequestException({
              code: 'TRADE_GROUP_CLOSED',
              message: 'Only an open or partial trade group can be written off',
            });
          }

          const [totals] = await tx
            .select({
              total: sql<string>`coalesce(sum(${lots.amount}), 0)::text`,
              remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
              remainingCost: sql<string>`coalesce(sum(${lots.remainingCostBasisUsd}), 0)::text`,
            })
            .from(lots)
            .where(eq(lots.tradeGroupId, group.id));

          const total = decimal(totals?.total ?? '0');
          const remaining = decimal(totals?.remaining ?? '0');
          const remainingCost = decimal(totals?.remainingCost ?? '0');

          if (remaining.lte(0) || total.lte(0)) {
            throw new BadRequestException({
              code: 'VALIDATION_ERROR',
              message: 'Trade group has no remaining position to write off',
            });
          }
          if (
            !options.allowAboveDust &&
            !dustStatus({
              remainingAmount: remaining,
              totalAmount: total,
              remainingCostUsd: remainingCost,
            }).isDust
          ) {
            throw new BadRequestException({
              code: 'TRADE_GROUP_DUST_TOO_LARGE',
              message: 'Remaining position is above the dust write-off threshold',
              details: {
                remainingAmount: remaining.toFixed(18),
                remainingCostBasisUsd: usdString(remainingCost),
                maxUsd: DUST_WRITE_OFF_MAX_USD.toFixed(2),
                maxRatio: DUST_WRITE_OFF_MAX_RATIO.toFixed(4),
              },
            });
          }

          assertAmount(asset, remaining, 'amount');
          const usd = remainingCost;

          add(account.id, asset.id, remaining.negated(), usd.negated());
          add(equity.id, asset.id, remaining, usd);
          work.push({
            kind: 'consume',
            asset,
            amount: remaining,
            proceedsUsd: new Decimal(0),
            feeUsd: new Decimal(0),
            realize: true,
            groupIds: [group.id],
          });
          tradeGroupId = group.id;
          break;
        }

        default: {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: 'Unsupported manual transaction type',
          });
        }
      }

      this.assertBalanced(drafts);
      await this.assertNonNegative(userId, drafts, tx);

      const type =
        input.type === 'buy' || input.type === 'sell' || input.type === 'swap'
          ? 'trade'
          : input.type === 'writeoff'
            ? 'adjustment'
            : input.type;
      const subtype = input.type === 'writeoff' ? 'adjustment' : input.type;

      const [transaction] = await tx
        .insert(transactions)
        .values({
          userId,
          type,
          subtype,
          source,
          sourceId: sourceId ?? null,
          tradeGroupId,
          occurredAt,
          notes,
          feesUsd: usdString(feesUsd),
        })
        .returning();

      if (!transaction) {
        throw new Error('Failed to create transaction');
      }

      const insertedPostings = await tx
        .insert(postings)
        .values(
          drafts.map((draft) => ({
            transactionId: transaction.id,
            accountId: draft.accountId,
            assetId: draft.assetId,
            amount: amountString(draft.amount),
            usdValue: usdString(draft.usdValue),
          })),
        )
        .returning();

      for (const item of work) {
        if (item.kind === 'acquire') {
          await this.createLot(
            userId,
            item.asset,
            item.amount,
            item.costBasisUsd,
            occurredAt,
            item.groupId,
            transaction.id,
            tx,
          );
        } else {
          await this.fifo.consume(
            userId,
            item.asset.id,
            amountString(item.amount),
            transaction.id,
            tx,
            {
              proceedsUsd: item.proceedsUsd,
              feeUsd: item.feeUsd,
              realize: item.realize,
              groupIds: item.groupIds,
            },
          );
        }
      }

      if (tradeDetail && tradeDetail.groupId) {
        await tx.insert(tradeDetails).values({
          tradeGroupId: tradeDetail.groupId,
          transactionId: transaction.id,
          referencePriceUsd: tradeDetail.referencePriceUsd
            ? usdString(tradeDetail.referencePriceUsd)
            : null,
          executionCostUsd: tradeDetail.executionCostUsd
            ? usdString(tradeDetail.executionCostUsd)
            : null,
        });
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
            feesUsd: usdString(feesUsd),
            reason: input.type === 'adjustment' || input.type === 'writeoff' ? input.reason : null,
            postings: drafts.map((draft) => ({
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
        await this.notifyClosedGroups(userId, result.transaction.id, closedGroupIds);
      } catch (error) {
        this.logger.warn(
          `Closed-trade notification failed for ${userId}: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }
    }

    if (input.type === 'sell' || input.type === 'swap') {
      await this.autoWriteOffDustAfterSale(userId, result.transaction.id, meta);
    }

    return {
      transaction: this.toContract(result.transaction, result.postings),
    };
  }

  private async autoWriteOffDustAfterSale(
    userId: string,
    transactionId: string,
    meta: LedgerMeta,
  ): Promise<void> {
    try {
      const groups = await this.db
        .selectDistinct({ id: tradeGroups.id, assetId: tradeGroups.assetId })
        .from(lotConsumptions)
        .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
        .innerJoin(tradeGroups, eq(lots.tradeGroupId, tradeGroups.id))
        .where(
          and(
            eq(lotConsumptions.disposalTransactionId, transactionId),
            eq(tradeGroups.userId, userId),
            inArray(tradeGroups.status, ['open', 'partial']),
          ),
        );
      if (groups.length === 0) return;

      let priceByAsset = new Map<string, { priceUsd: string }>();
      try {
        priceByAsset = await this.pricing.latestForAssets([
          ...new Set(groups.map((group) => group.assetId)),
        ]);
      } catch (error) {
        this.logger.warn(
          `Automatic dust pricing failed before cleanup: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }

      for (const group of groups) {
        try {
          const [totals] = await this.db
            .select({
              total: sql<string>`coalesce(sum(${lots.amount}), 0)::text`,
              remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
              remainingCost: sql<string>`coalesce(sum(${lots.remainingCostBasisUsd}), 0)::text`,
            })
            .from(lots)
            .where(eq(lots.tradeGroupId, group.id));
          const total = decimal(totals?.total ?? '0');
          const remaining = decimal(totals?.remaining ?? '0');
          const remainingCost = decimal(totals?.remainingCost ?? '0');
          const quote = priceByAsset.get(group.assetId);
          const marketValue = quote ? remaining.mul(decimal(quote.priceUsd)) : remainingCost;
          if (
            !dustStatus({
              remainingAmount: remaining,
              totalAmount: total,
              remainingCostUsd: remainingCost,
              marketValueUsd: marketValue,
            }).isDust
          ) {
            continue;
          }

          const [firstLot] = await this.db
            .select({ acquisitionTransactionId: lots.acquisitionTransactionId })
            .from(lots)
            .where(eq(lots.tradeGroupId, group.id))
            .limit(1);
          const [posting] = firstLot
            ? await this.db
                .select({ accountId: postings.accountId })
                .from(postings)
                .where(
                  and(
                    eq(postings.transactionId, firstLot.acquisitionTransactionId),
                    eq(postings.assetId, group.assetId),
                    sql`${postings.amount} > 0`,
                  ),
                )
                .limit(1)
            : [];
          if (!posting) continue;

          const [asset] = await this.db
            .select({ symbol: assets.symbol })
            .from(assets)
            .where(eq(assets.id, group.assetId))
            .limit(1);

          await this.createManual(
            userId,
            {
              type: 'writeoff',
              accountId: posting.accountId,
              assetId: group.assetId,
              tradeGroupId: group.id,
              reason: `Автоматическое списание пыли: ${remaining.toFixed(18)} ${asset?.symbol ?? ''} (${usdString(marketValue)})`,
            },
            meta,
            `auto-dust:${group.id}`,
            { source: 'system', sourceId: `dust:${group.id}` },
          );
        } catch (error) {
          this.logger.warn(
            `Automatic dust write-off failed for group ${group.id}: ${
              error instanceof Error ? error.message : 'unknown error'
            }`,
          );
        }
      }
    } catch (error) {
      this.logger.warn(
        `Automatic dust cleanup failed after transaction ${transactionId}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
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

  private async notifyClosedGroups(
    userId: string,
    transactionId: string,
    groupIds: string[],
  ): Promise<void> {
    const rows = await this.db
      .select({
        id: tradeGroups.id,
        status: tradeGroups.status,
        symbol: assets.symbol,
      })
      .from(tradeGroups)
      .innerJoin(assets, eq(tradeGroups.assetId, assets.id))
      .where(and(eq(tradeGroups.userId, userId), inArray(tradeGroups.id, groupIds)));

    for (const group of rows) {
      if (group.status !== 'closed') continue;
      const [totals] = await this.db
        .select({
          realizedPnlUsd: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
          costBasisUsd: sql<string>`coalesce(sum(${lotConsumptions.costBasisUsd}), 0)::text`,
        })
        .from(lotConsumptions)
        .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
        .where(
          and(
            eq(lots.tradeGroupId, group.id),
            eq(lotConsumptions.disposalTransactionId, transactionId),
          ),
        );

      await this.tradingNotifications.manualTradeClosed(userId, {
        groupId: group.id,
        symbol: group.symbol,
        realizedPnlUsd: totals?.realizedPnlUsd ?? '0',
        costBasisUsd: totals?.costBasisUsd ?? '0',
      });
    }
  }

  async list(userId: string, query: TransactionsListQuery): Promise<TransactionsPageResponse> {
    const conditions = [eq(transactions.userId, userId)];

    if (query.type) conditions.push(eq(transactions.type, query.type));
    if (query.subtype) conditions.push(eq(transactions.subtype, query.subtype));
    if (query.source) conditions.push(eq(transactions.source, query.source));
    if (query.tradeGroupId) conditions.push(eq(transactions.tradeGroupId, query.tradeGroupId));
    if (query.from) conditions.push(gte(transactions.occurredAt, new Date(query.from)));
    if (query.to) conditions.push(lte(transactions.occurredAt, new Date(query.to)));
    if (query.assetId) {
      conditions.push(
        inArray(
          transactions.id,
          this.db
            .select({ id: postings.transactionId })
            .from(postings)
            .where(eq(postings.assetId, query.assetId)),
        ),
      );
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push(
        or(ilike(transactions.notes, pattern), ilike(transactions.sourceId, pattern))!,
      );
    }
    if (query.cursor) {
      const cursor = decodeCursor<{ occurredAt: string; id: string }>(query.cursor);

      if (
        typeof cursor.occurredAt !== 'string' ||
        !isUuid(cursor.id) ||
        Number.isNaN(new Date(cursor.occurredAt).getTime())
      ) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Invalid pagination cursor',
        });
      }

      const cursorDate = new Date(cursor.occurredAt);
      conditions.push(
        or(
          lt(transactions.occurredAt, cursorDate),
          and(eq(transactions.occurredAt, cursorDate), lt(transactions.id, cursor.id)),
        )!,
      );
    }

    const rows = await this.db
      .select()
      .from(transactions)
      .where(and(...conditions))
      .orderBy(desc(transactions.occurredAt), desc(transactions.id))
      .limit(query.limit + 1);
    const page = makePage(rows, query.limit, (row) =>
      encodeCursor({ occurredAt: row.occurredAt.toISOString(), id: row.id }),
    );

    if (page.data.length === 0) {
      return {
        transactions: [],
        page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
      };
    }

    const postingRows = await this.db
      .select()
      .from(postings)
      .where(
        inArray(
          postings.transactionId,
          page.data.map((row) => row.id),
        ),
      );

    const byTransaction = new Map<string, PostingContract[]>();

    for (const posting of postingRows) {
      const list = byTransaction.get(posting.transactionId) ?? [];
      list.push({
        id: posting.id,
        accountId: posting.accountId,
        assetId: posting.assetId,
        amount: posting.amount,
        usdValue: posting.usdValue,
      });
      byTransaction.set(posting.transactionId, list);
    }

    return {
      transactions: page.data.map((row) => this.toContract(row, byTransaction.get(row.id) ?? [])),
      page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
    };
  }

  async get(userId: string, transactionId: string): Promise<TransactionContract> {
    const [row] = await this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Transaction not found',
      });
    }

    const postingRows = await this.db
      .select()
      .from(postings)
      .where(eq(postings.transactionId, row.id));

    return this.toContract(
      row,
      postingRows.map((posting) => ({
        id: posting.id,
        accountId: posting.accountId,
        assetId: posting.assetId,
        amount: posting.amount,
        usdValue: posting.usdValue,
      })),
    );
  }

  private toContract(
    transaction: Transaction,
    postingRows: Array<{
      id: string;
      accountId: string;
      assetId: string;
      amount: string;
      usdValue: string;
    }>,
  ): TransactionContract {
    return {
      id: transaction.id,
      type: transaction.type,
      subtype: transaction.subtype,
      source: transaction.source,
      sourceId: transaction.sourceId,
      tradeGroupId: transaction.tradeGroupId,
      occurredAt: transaction.occurredAt.toISOString(),
      notes: transaction.notes,
      feesUsd: transaction.feesUsd,
      postings: postingRows.map((posting) => ({
        id: posting.id,
        accountId: posting.accountId,
        assetId: posting.assetId,
        amount: posting.amount,
        usdValue: posting.usdValue,
      })),
    };
  }

  private assertBalanced(drafts: PostingDraft[]): void {
    const byAsset = new Map<string, Decimal>();

    for (const draft of drafts) {
      if (draft.amount.decimalPlaces() > AMOUNT_SCALE) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `Amounts support at most ${AMOUNT_SCALE} decimal places`,
        });
      }

      if (draft.usdValue.decimalPlaces() > USD_SCALE) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `USD values support at most ${USD_SCALE} decimal places`,
        });
      }

      if (draft.amount.abs().gte(new Decimal('1e18'))) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Amount is too large',
        });
      }

      if (draft.usdValue.abs().gte(new Decimal('1e16'))) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'USD value is too large',
        });
      }

      byAsset.set(draft.assetId, (byAsset.get(draft.assetId) ?? new Decimal(0)).plus(draft.amount));
    }

    for (const [assetId, total] of byAsset) {
      if (!total.isZero()) {
        throw new Error(`Unbalanced ledger postings for asset ${assetId}`);
      }
    }
  }

  private async assertNonNegative(
    userId: string,
    drafts: PostingDraft[],
    executor: DbExecutor,
  ): Promise<void> {
    const accountIds = [...new Set(drafts.map((draft) => draft.accountId))];
    const accountRows = await executor
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), inArray(accounts.id, accountIds)));
    const accountById = new Map(accountRows.map((account) => [account.id, account]));
    const assetRows = await executor
      .select({ id: assets.id, chainId: assets.chainId, symbol: assets.symbol })
      .from(assets)
      .where(inArray(assets.id, [...new Set(drafts.map((draft) => draft.assetId))]));
    const assetById = new Map(assetRows.map((asset) => [asset.id, asset]));

    for (const draft of drafts) {
      const account = accountById.get(draft.accountId);
      const asset = assetById.get(draft.assetId);

      if (!asset) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Asset not found',
          details: { assetId: draft.assetId },
        });
      }

      if (account?.type === 'wallet' && account.chainId && account.chainId !== asset.chainId) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `Asset ${asset.symbol} does not belong to the selected wallet chain`,
          details: {
            accountId: account.id,
            assetId: asset.id,
            accountChainId: account.chainId,
            assetChainId: asset.chainId,
          },
        });
      }
    }

    const deltas = new Map<string, { accountId: string; assetId: string; amount: Decimal }>();

    for (const draft of drafts) {
      const key = `${draft.accountId}:${draft.assetId}`;
      const existing = deltas.get(key);
      deltas.set(key, {
        accountId: draft.accountId,
        assetId: draft.assetId,
        amount: (existing?.amount ?? new Decimal(0)).plus(draft.amount),
      });
    }

    for (const delta of deltas.values()) {
      if (!delta.amount.isNegative()) continue;

      const account = accountById.get(delta.accountId);

      if (!account || account.type !== 'wallet') continue;

      const current = decimal(
        await this.accounts.balance(delta.accountId, delta.assetId, executor),
      );
      const next = current.plus(delta.amount);

      if (next.isNegative()) {
        throw new BadRequestException({
          code: 'NEGATIVE_BALANCE',
          message: 'Insufficient balance for this account and asset',
          details: {
            accountId: delta.accountId,
            assetId: delta.assetId,
            current: current.toFixed(18),
            change: delta.amount.toFixed(18),
          },
        });
      }
    }
  }

  private async createGroup(
    userId: string,
    assetId: string,
    openedAt: Date,
    executor: DbExecutor,
    protection?: { stopLossPct?: number | null; takeProfitPct?: number | null },
  ): Promise<string> {
    const [group] = await executor
      .insert(tradeGroups)
      .values({
        userId,
        assetId,
        status: 'open',
        openedAt,
        stopLossPct:
          protection?.stopLossPct === null || protection?.stopLossPct === undefined
            ? null
            : String(protection.stopLossPct),
        takeProfitPct:
          protection?.takeProfitPct === null || protection?.takeProfitPct === undefined
            ? null
            : String(protection.takeProfitPct),
      })
      .returning({ id: tradeGroups.id });

    if (!group) {
      throw new Error('Failed to create trade group');
    }

    return group.id;
  }

  private async createLot(
    userId: string,
    asset: Asset,
    amount: Decimal,
    costBasisUsd: Decimal,
    acquiredAt: Date,
    groupId: string | null,
    transactionId: string,
    executor: DbExecutor,
  ): Promise<void> {
    if (asset.isCashEquivalent) {
      return;
    }

    await executor.insert(lots).values({
      userId,
      assetId: asset.id,
      tradeGroupId: groupId,
      acquisitionTransactionId: transactionId,
      amount: amountString(amount),
      remainingAmount: amountString(amount),
      costBasisUsd: usdString(costBasisUsd),
      remainingCostBasisUsd: usdString(costBasisUsd),
      acquiredAt,
    });
  }
}
