import { BadRequestException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { lots, tradeGroups, type Asset, type DbExecutor } from '@nexter/db';
import { Decimal, amountString, decimal, usdString } from '../../shared/money/decimal';
import type { FifoService } from './fifo.service';
import {
  addFeePostings,
  assertAmount,
  resolveFee,
  resolveUsd,
  type ManualEntryContext,
  type TradeTransactionInput,
} from './ledger.postings';
import { assertSwapCloseGroups, createTradeGroup } from './ledger.trade-groups';
import type { LotWork } from './ledger.types';

export async function createLot(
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

export async function applyLotWork(
  fifo: FifoService,
  userId: string,
  work: LotWork[],
  occurredAt: Date,
  transactionId: string,
  executor: DbExecutor,
): Promise<void> {
  for (const item of work) {
    if (item.kind === 'acquire') {
      await createLot(
        userId,
        item.asset,
        item.amount,
        item.costBasisUsd,
        occurredAt,
        item.groupId,
        transactionId,
        executor,
      );
    } else {
      await fifo.consume(
        userId,
        item.asset.id,
        amountString(item.amount),
        transactionId,
        executor,
        {
          proceedsUsd: item.proceedsUsd,
          feeUsd: item.feeUsd,
          realize: item.realize,
          groupIds: item.groupIds,
        },
      );
    }
  }
}

export async function buildTradeEntry(
  ctx: ManualEntryContext,
  input: TradeTransactionInput,
): Promise<void> {
  const {
    userId,
    tx,
    accounts: accountsService,
    assets: assetsService,
    policy,
    includeGas,
    occurredAt,
    sourceOverride,
    state,
  } = ctx;
  const { drafts, work } = state;
  let feesUsd = state.feesUsd;
  let tradeGroupId = state.tradeGroupId;
  let tradeDetail = state.tradeDetail;

  const add = (accountId: string, assetId: string, amount: Decimal, usdValue: Decimal) => {
    drafts.push({ accountId, assetId, amount, usdValue });
  };

  const addExternal = (assetId: string, amount: Decimal, usdValue: Decimal) => {
    drafts.push({ accountId: ctx.externalAccountId, assetId, amount, usdValue });
  };

  switch (input.type) {
    case 'buy': {
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const base = await assetsService.require(input.assetId, tx);
      const quote = await assetsService.require(input.quoteAssetId, tx);

      policy.assertAccountAssetChain(account, base);
      policy.assertAccountAssetChain(account, quote);
      if (!sourceOverride) {
        await policy.assertBuyAssetAllowed(userId, base.id, tx);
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

      const fee = await resolveFee(
        assetsService,
        tx,
        input.feeAssetId,
        input.feeAmount,
        input.feeUsdValue,
      );
      const feeCapitalized = !base.isCashEquivalent && includeGas;
      feesUsd = fee && !feeCapitalized ? fee.usd : new Decimal(0);

      add(account.id, base.id, baseAmount, tradeUsd);
      addExternal(base.id, baseAmount.negated(), tradeUsd.negated());
      add(account.id, quote.id, quoteAmount.negated(), tradeUsd.negated());
      addExternal(quote.id, quoteAmount, tradeUsd);
      addFeePostings(drafts, ctx.externalAccountId, account.id, fee);

      if (!base.isCashEquivalent) {
        tradeGroupId = await createTradeGroup(userId, base.id, occurredAt, tx, {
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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const base = await assetsService.require(input.assetId, tx);
      const proceedsAsset = await assetsService.require(input.proceedsAssetId, tx);

      policy.assertAccountAssetChain(account, base);
      policy.assertAccountAssetChain(account, proceedsAsset);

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
        await policy.assertSellableGroup(userId, input.tradeGroupId, base.id, baseAmount, tx);
      }

      const proceedsUsd = resolveUsd(proceedsAsset, proceedsAmount, input.usdValue, 'usdValue');

      if (proceedsUsd.lte(0)) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'A positive usdValue is required for a trade',
        });
      }

      const fee = await resolveFee(
        assetsService,
        tx,
        input.feeAssetId,
        input.feeAmount,
        input.feeUsdValue,
      );
      const feeCapitalized = !base.isCashEquivalent && includeGas;
      feesUsd = fee && !feeCapitalized ? fee.usd : new Decimal(0);

      add(account.id, base.id, baseAmount.negated(), proceedsUsd.negated());
      addExternal(base.id, baseAmount, proceedsUsd);
      add(account.id, proceedsAsset.id, proceedsAmount, proceedsUsd);
      addExternal(proceedsAsset.id, proceedsAmount.negated(), proceedsUsd.negated());
      addFeePostings(drafts, ctx.externalAccountId, account.id, fee);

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
      const account = await accountsService.requireWallet(userId, input.accountId, tx);
      const tokenIn = await assetsService.require(input.assetInId, tx);
      const tokenOut = await assetsService.require(input.assetOutId, tx);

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
        await assertSwapCloseGroups(userId, tokenIn, tokenOut, amountIn, input.closeGroupIds, tx);
      }

      const fee = await resolveFee(
        assetsService,
        tx,
        input.feeAssetId,
        input.feeAmount,
        input.feeUsdValue,
      );
      const feeCapitalized = !tokenOut.isCashEquivalent && includeGas;
      feesUsd = fee && !feeCapitalized ? fee.usd : new Decimal(0);

      add(account.id, tokenIn.id, amountIn.negated(), inUsd.negated());
      addExternal(tokenIn.id, amountIn, inUsd);
      add(account.id, tokenOut.id, amountOut, outUsd);
      addExternal(tokenOut.id, amountOut.negated(), outUsd.negated());
      addFeePostings(drafts, ctx.externalAccountId, account.id, fee);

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
        tradeGroupId = await createTradeGroup(userId, tokenOut.id, occurredAt, tx, {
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

    default: {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Unsupported manual transaction type',
      });
    }
  }

  state.feesUsd = feesUsd;
  state.tradeGroupId = tradeGroupId;
  state.tradeDetail = tradeDetail;
}
