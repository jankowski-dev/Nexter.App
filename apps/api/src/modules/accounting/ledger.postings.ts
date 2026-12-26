import { BadRequestException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import {
  accounts,
  assets,
  postings,
  tradeDetails,
  transactions,
  type Asset,
  type DbExecutor,
  type Transaction,
} from '@nexter/db';
import type { ManualTransactionRequest, WriteoffTransactionRequest } from '@nexter/contracts';
import {
  AMOUNT_SCALE,
  USD_SCALE,
  Decimal,
  amountString,
  decimal,
  usdString,
} from '../../shared/money/decimal';
import type { AccountsService } from './accounts.service';
import type { AssetsService } from './assets.service';
import { resolveWriteoffGroup } from './ledger.trade-groups';
import type {
  LedgerSourceOverride,
  ManualEntryState,
  PostingDraft,
  TradeDetailDraft,
} from './ledger.types';
import type { TradePolicyService } from './trade-policy.service';

export type TradeTransactionInput = Extract<
  ManualTransactionRequest,
  { type: 'buy' | 'sell' | 'swap' }
>;

export type NonTradeTransactionInput =
  Exclude<ManualTransactionRequest, { type: 'buy' | 'sell' | 'swap' }> | WriteoffTransactionRequest;

export interface ManualEntryContext {
  userId: string;
  tx: DbExecutor;
  accounts: AccountsService;
  assets: AssetsService;
  policy: TradePolicyService;
  includeGas: boolean;
  occurredAt: Date;
  sourceOverride?: LedgerSourceOverride;
  externalAccountId: string;
  allowAboveDust: boolean;
  state: ManualEntryState;
}

export function toUsd(value: Decimal): Decimal {
  return new Decimal(usdString(value));
}

export function assertAmount(asset: Asset, amount: Decimal, label: string): void {
  if (amount.decimalPlaces() > asset.decimals) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: `${label} supports at most ${asset.decimals} decimal places for ${asset.symbol}`,
      details: { assetId: asset.id, decimals: asset.decimals },
    });
  }
}

export function resolveUsd(
  asset: Asset,
  amount: Decimal,
  provided: string | undefined,
  label: string,
): Decimal {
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
}

export async function resolveFee(
  assetsService: AssetsService,
  executor: DbExecutor,
  feeAssetId: string | undefined,
  feeAmount: string | undefined,
  feeUsdValue: string | undefined,
): Promise<{ asset: Asset; amount: Decimal; usd: Decimal } | null> {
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

  const feeAsset = await assetsService.require(feeAssetId, executor);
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
}

export function addFeePostings(
  drafts: PostingDraft[],
  externalAccountId: string,
  accountId: string,
  fee: { asset: Asset; amount: Decimal; usd: Decimal } | null,
): void {
  if (!fee) return;

  if (fee.amount.lte(0) || fee.usd.lte(0)) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Fee amount and value must be positive',
    });
  }

  drafts.push({
    accountId,
    assetId: fee.asset.id,
    amount: fee.amount.negated(),
    usdValue: fee.usd.negated(),
  });
  drafts.push({
    accountId: externalAccountId,
    assetId: fee.asset.id,
    amount: fee.amount,
    usdValue: fee.usd,
  });
}

export function assertBalanced(drafts: PostingDraft[]): void {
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

export async function assertNonNegative(
  accountsService: AccountsService,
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
      await accountsService.balance(delta.accountId, delta.assetId, executor),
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

export async function insertManualTransaction(
  executor: DbExecutor,
  values: {
    userId: string;
    type: Transaction['type'];
    subtype: Transaction['subtype'];
    source: Transaction['source'];
    sourceId: string | null;
    tradeGroupId: string | null;
    occurredAt: Date;
    notes: string | null;
    feesUsd: string;
  },
  drafts: PostingDraft[],
): Promise<{
  transaction: Transaction;
  insertedPostings: Array<typeof postings.$inferSelect>;
}> {
  const [transaction] = await executor.insert(transactions).values(values).returning();

  if (!transaction) {
    throw new Error('Failed to create transaction');
  }

  const insertedPostings = await executor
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

  return { transaction, insertedPostings };
}

export async function insertTradeDetail(
  executor: DbExecutor,
  transactionId: string,
  tradeDetail: TradeDetailDraft,
): Promise<void> {
  await executor.insert(tradeDetails).values({
    tradeGroupId: tradeDetail.groupId,
    transactionId,
    referencePriceUsd: tradeDetail.referencePriceUsd
      ? usdString(tradeDetail.referencePriceUsd)
      : null,
    executionCostUsd: tradeDetail.executionCostUsd ? usdString(tradeDetail.executionCostUsd) : null,
  });
}

export async function buildNonTradeEntry(
  ctx: ManualEntryContext,
  input: NonTradeTransactionInput,
): Promise<void> {
  const { userId, tx, accounts: accountsService, assets: assetsService, state } = ctx;
  const { drafts, work } = state;
  let feesUsd = state.feesUsd;
  let tradeGroupId = state.tradeGroupId;

  const add = (accountId: string, assetId: string, amount: Decimal, usdValue: Decimal) => {
    drafts.push({ accountId, assetId, amount, usdValue });
  };

  const addExternal = (assetId: string, amount: Decimal, usdValue: Decimal) => {
    drafts.push({ accountId: ctx.externalAccountId, assetId, amount, usdValue });
  };

  switch (input.type) {
    case 'transfer': {
      const from = await accountsService.requireWallet(userId, input.fromAccountId, tx);
      const to = await accountsService.requireWallet(userId, input.toAccountId, tx);
      const asset = await assetsService.require(input.assetId, tx);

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

      const fee = await resolveFee(
        assetsService,
        tx,
        input.feeAssetId,
        input.feeAmount,
        input.feeUsdValue,
      );
      feesUsd = fee?.usd ?? new Decimal(0);

      add(from.id, asset.id, amount.negated(), transferUsd.negated());
      add(to.id, asset.id, amount, transferUsd);
      addFeePostings(drafts, ctx.externalAccountId, from.id, fee);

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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const asset = await assetsService.require(input.assetId, tx);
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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const asset = await assetsService.require(input.assetId, tx);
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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const asset = await assetsService.require(input.assetId, tx);
      const income = await accountsService.systemAccount(userId, 'income', tx);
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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const asset = await assetsService.require(input.assetId, tx);
      const equity = await accountsService.systemAccount(userId, 'equity', tx);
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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const asset = await assetsService.require(input.assetId, tx);
      const equity = await accountsService.systemAccount(userId, 'equity', tx);

      const resolved = await resolveWriteoffGroup(
        userId,
        asset,
        input.tradeGroupId,
        tx,
        ctx.allowAboveDust,
      );
      assertAmount(asset, resolved.remaining, 'amount');
      const usd = resolved.usd;

      add(account.id, asset.id, resolved.remaining.negated(), usd.negated());
      add(equity.id, asset.id, resolved.remaining, usd);
      work.push({
        kind: 'consume',
        asset,
        amount: resolved.remaining,
        proceedsUsd: new Decimal(0),
        feeUsd: new Decimal(0),
        realize: true,
        groupIds: [resolved.groupId],
      });
      tradeGroupId = resolved.groupId;
      break;
    }

    default: {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Unsupported manual transaction type',
      });
    }
  }

  state.feesUsd = feesUsd;
  state.tradeGroupId = tradeGroupId;
}
