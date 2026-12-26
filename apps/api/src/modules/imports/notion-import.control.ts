import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  assets,
  chains,
  importRows,
  lots,
  tradeGroups,
  transactions,
  type DbExecutor,
} from '@nexter/db';
import type { ImportRowStatus } from '@nexter/contracts';
import { Decimal, decimal } from '../../shared/money/decimal';
import type {
  NormalizedOrder,
  NormalizedSource,
  NormalizedTransaction,
} from './notion-import.parser';

export interface ImportMeta {
  ip?: string;
  userAgent?: string;
}

export const NOTION = 'notion';
export const BSC = 'bsc';
export const QUALITY_FLAGS = {
  chainKnown: false,
  contractKnown: false,
  networkFeeIncluded: false,
  priceSource: 'notion',
  reconciled: false,
  assetVerified: false,
};

export const buySourceId = (orderId: string) => `notion:order:${orderId}:buy`;
export const sellSourceId = (orderId: string) => `notion:order:${orderId}:sell`;
export const cashSourceId = (pageId: string) => `notion:transaction:${pageId}`;

export interface RowDecision {
  status: ImportRowStatus;
  error: string | null;
}

export interface Detection {
  orderDecisions: Map<string, RowDecision>;
  transactionDecisions: Map<string, RowDecision>;
  newOrders: number;
  updatedOrders: number;
  skippedOrders: number;
  newTransactions: number;
  skippedTransactions: number;
  newAssets: number;
  reusedAssets: number;
  errors: string[];
  warnings: string[];
}

export async function lockUser(userId: string, executor: DbExecutor): Promise<void> {
  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`accounting:${userId}`})::bigint)`,
  );
}

export async function detectExisting(
  userId: string,
  parsed: {
    source: NormalizedSource[];
    orders: NormalizedOrder[];
    transactions: NormalizedTransaction[];
  },
  executor: DbExecutor,
): Promise<Detection> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const orderDecisions = new Map<string, RowDecision>();
  const transactionDecisions = new Map<string, RowDecision>();

  const [chain] = await executor.select().from(chains).where(eq(chains.code, BSC)).limit(1);

  if (!chain) {
    errors.push(`Chain ${BSC} is not seeded`);
  }

  const assetRows = chain
    ? await executor.select().from(assets).where(eq(assets.chainId, chain.id))
    : [];
  const assetById = new Map(assetRows.map((row) => [row.id, row]));
  const existingSymbols = new Set(assetRows.map((row) => row.symbol));
  const symbolsToCheck = new Set<string>([
    'USDT',
    ...parsed.source.map((row) => row.symbol),
    ...parsed.orders.map((row) => row.destinationSymbol),
  ]);
  let newAssets = 0;
  let reusedAssets = 0;

  for (const symbol of symbolsToCheck) {
    if (existingSymbols.has(symbol)) reusedAssets += 1;
    else newAssets += 1;
  }

  const sourceIds = [
    ...parsed.orders.flatMap((order) => [buySourceId(order.orderId), sellSourceId(order.orderId)]),
    ...parsed.transactions.map((transaction) => cashSourceId(transaction.sourceId)),
  ];
  const existingTransactions =
    sourceIds.length === 0
      ? []
      : await executor
          .select()
          .from(transactions)
          .where(
            and(
              eq(transactions.userId, userId),
              eq(transactions.source, NOTION),
              inArray(transactions.sourceId, sourceIds),
            ),
          );
  const existingBySourceId = new Map(
    existingTransactions
      .filter((row): row is typeof row & { sourceId: string } => Boolean(row.sourceId))
      .map((row) => [row.sourceId, row]),
  );

  const buyOnlyOrderRows = parsed.orders.filter((order) => {
    const buy = existingBySourceId.has(buySourceId(order.orderId));
    const sell = existingBySourceId.has(sellSourceId(order.orderId));
    return buy && !sell;
  });
  const buyOnlyTransactionIds = buyOnlyOrderRows
    .map((order) => existingBySourceId.get(buySourceId(order.orderId)))
    .flatMap((row) => (row ? [row.id] : []));
  const buyOnlyGroupIds = [
    ...new Set(
      buyOnlyOrderRows
        .map((order) => existingBySourceId.get(buySourceId(order.orderId)))
        .map((row) => row?.tradeGroupId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const groupById = new Map(
    buyOnlyGroupIds.length === 0
      ? []
      : (
          await executor.select().from(tradeGroups).where(inArray(tradeGroups.id, buyOnlyGroupIds))
        ).map((row) => [row.id, row]),
  );
  const lotByBuyTransaction = new Map(
    buyOnlyTransactionIds.length === 0
      ? []
      : (
          await executor
            .select()
            .from(lots)
            .where(inArray(lots.acquisitionTransactionId, buyOnlyTransactionIds))
        ).map((row) => [row.acquisitionTransactionId, row]),
  );

  let newOrders = 0;
  let updatedOrders = 0;
  let skippedOrders = 0;
  let newTransactions = 0;
  let skippedTransactions = 0;

  for (const order of parsed.orders) {
    const buy = existingBySourceId.get(buySourceId(order.orderId));
    const sell = existingBySourceId.get(sellSourceId(order.orderId));

    if (buy && sell) {
      skippedOrders += 1;
      orderDecisions.set(order.sourceId, {
        status: 'skipped',
        error: 'Already imported',
      });
      continue;
    }

    if (sell && !buy) {
      const message = `Order ${order.orderId}: sell transaction exists without buy`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    if (!buy) {
      newOrders += 1;
      orderDecisions.set(order.sourceId, { status: 'pending', error: null });
      continue;
    }

    if (!buy.tradeGroupId) {
      const message = `Order ${order.orderId}: existing buy has no trade group`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    const group = groupById.get(buy.tradeGroupId);

    if (!group) {
      const message = `Order ${order.orderId}: existing trade group not found`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    const groupAsset = assetById.get(group.assetId);

    if (!groupAsset || groupAsset.symbol !== order.destinationSymbol) {
      const message = `Order ${order.orderId}: existing trade group asset does not match`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    const lot = lotByBuyTransaction.get(buy.id);

    if (!lot) {
      const message = `Order ${order.orderId}: existing lot not found`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    if (!decimal(lot.amount).eq(decimal(order.destinationAmount))) {
      const message = `Order ${order.orderId}: existing lot amount does not match the export`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    if (!decimal(lot.costBasisUsd).eq(decimal(order.buyUsd))) {
      const message = `Order ${order.orderId}: existing lot cost basis does not match the export`;
      errors.push(message);
      orderDecisions.set(order.sourceId, { status: 'error', error: message });
      continue;
    }

    const lotFullyOpen =
      decimal(lot.remainingAmount).eq(decimal(order.destinationAmount)) &&
      decimal(lot.remainingCostBasisUsd).eq(decimal(order.buyUsd));

    if (order.status !== 'closed' && group.status === order.status && lotFullyOpen) {
      skippedOrders += 1;
      orderDecisions.set(order.sourceId, {
        status: 'skipped',
        error: 'Already imported',
      });
      continue;
    }

    if (!lotFullyOpen) {
      if (order.status === 'closed') {
        const message = `Order ${order.orderId}: existing lot is not fully open`;
        errors.push(message);
        orderDecisions.set(order.sourceId, { status: 'error', error: message });
        continue;
      }

      const message = `Order ${order.orderId}: existing lot has later ledger activity; left unchanged`;
      warnings.push(message);
      skippedOrders += 1;
      orderDecisions.set(order.sourceId, { status: 'skipped', error: null });
      continue;
    }

    updatedOrders += 1;
    orderDecisions.set(order.sourceId, { status: 'pending', error: null });
  }

  for (const transaction of parsed.transactions) {
    if (existingBySourceId.has(cashSourceId(transaction.sourceId))) {
      skippedTransactions += 1;
      transactionDecisions.set(transaction.sourceId, {
        status: 'skipped',
        error: 'Already imported',
      });
    } else {
      newTransactions += 1;
      transactionDecisions.set(transaction.sourceId, {
        status: 'pending',
        error: null,
      });
    }
  }

  if (newAssets > 0) {
    warnings.push(`${newAssets} assets will be created as unverified BSC assets`);
  }

  return {
    orderDecisions,
    transactionDecisions,
    newOrders,
    updatedOrders,
    skippedOrders,
    newTransactions,
    skippedTransactions,
    newAssets,
    reusedAssets,
    errors,
    warnings,
  };
}

export async function markRow(
  importId: string,
  entityType: 'source' | 'order' | 'transaction',
  sourceId: string,
  status: ImportRowStatus,
  transactionId: string | null,
  error: string | null,
  executor: DbExecutor,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await executor
    .update(importRows)
    .set({ status, transactionId, error, metadata })
    .where(
      and(
        eq(importRows.importId, importId),
        eq(importRows.entityType, entityType),
        eq(importRows.sourceId, sourceId),
      ),
    );
}

export function assertBalanced(
  postingsToCheck: Array<{
    transactionId: string;
    accountId: string;
    assetId: string;
    amount: string;
    usdValue: string;
  }>,
): void {
  const byAsset = new Map<string, Decimal>();

  for (const posting of postingsToCheck) {
    const amount = decimal(posting.amount);
    const usdValue = decimal(posting.usdValue);

    if (amount.decimalPlaces() > 18) {
      throw new Error('Import amount supports at most 18 decimal places');
    }
    if (usdValue.decimalPlaces() > 8) {
      throw new Error('Import USD value supports at most 8 decimal places');
    }
    if (amount.abs().gte(new Decimal('1e18')) || usdValue.abs().gte(new Decimal('1e16'))) {
      throw new Error('Import posting is too large');
    }

    byAsset.set(posting.assetId, (byAsset.get(posting.assetId) ?? new Decimal(0)).plus(amount));
  }

  for (const total of byAsset.values()) {
    if (!total.isZero()) {
      throw new Error('Imported ledger postings are not balanced');
    }
  }
}
