import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  accounts,
  assets,
  chains,
  importRows,
  imports,
  lots,
  postings,
  prices,
  tradeGroups,
  transactions,
  type Database,
  type DbExecutor,
} from '@nexter/db';
import type { ImportSummary } from '@nexter/contracts';
import type { AuditService } from '../../shared/audit/audit.service';
import { decimal, usdString } from '../../shared/money/decimal';
import type { AccountingBootstrapService } from '../accounting/accounting-bootstrap.service';
import {
  insertCashTransaction,
  insertNewOrder,
  reconcileExistingOrder,
} from './notion-import.commit-ledger';
import {
  BSC,
  NOTION,
  QUALITY_FLAGS,
  buySourceId,
  detectExisting,
  lockUser,
  markRow,
  sellSourceId,
  type ImportMeta,
} from './notion-import.control';
import type {
  NormalizedOrder,
  NormalizedSource,
  NormalizedTransaction,
} from './notion-import.parser';

export async function commitImport(
  deps: { db: Database; bootstrap: AccountingBootstrapService; audit: AuditService },
  userId: string,
  importId: string,
  meta: ImportMeta,
): Promise<void> {
  await deps.db.transaction(async (tx) => {
    await lockUser(userId, tx);

    const [importRecord] = await tx
      .select()
      .from(imports)
      .where(and(eq(imports.id, importId), eq(imports.userId, userId)))
      .limit(1)
      .for('update');

    if (!importRecord) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Import not found' });
    }
    if (importRecord.status !== 'preview') {
      throw new ConflictException({
        code: 'CONFLICT',
        message: `Import is ${importRecord.status}`,
      });
    }

    const summary = importRecord.summary as unknown as ImportSummary;
    const rows = await tx.select().from(importRows).where(eq(importRows.importId, importId));
    const rowErrors = rows
      .filter((row) => row.status === 'error')
      .map((row) => row.error)
      .filter((error): error is string => Boolean(error));

    if (summary.errors.length > 0) {
      if (rowErrors.length > 0) {
        throw new ConflictException({
          code: 'IMPORT_CONFLICT',
          message: 'Import has conflicts and cannot be committed',
          details: rowErrors,
        });
      }

      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Import has errors and cannot be committed',
        details: summary.errors,
      });
    }

    await deps.bootstrap.ensureDefaults(userId, tx, meta, true);

    const [chain] = await tx.select().from(chains).where(eq(chains.code, BSC)).limit(1);

    if (!chain) throw new Error('BSC chain is not seeded');

    const wallet = await requireAccount(userId, 'Tangem BSC', tx);
    const external = await requireAccount(userId, 'External', tx);
    const usdt = await ensureAsset(
      {
        symbol: 'USDT',
        name: 'Tether USD',
        coingeckoId: 'tether',
        description: null,
        priceUsd: null,
        isStablecoin: true,
        sourceId: null,
        raw: {},
      },
      chain.id,
      tx,
    );

    const sourceData = rows
      .filter((row) => row.entityType === 'source')
      .map((row) => row.data as unknown as NormalizedSource);
    const orderData = rows
      .filter((row) => row.entityType === 'order')
      .map((row) => row.data as unknown as NormalizedOrder)
      .sort((a, b) => a.openedAt.localeCompare(b.openedAt) || a.orderId.localeCompare(b.orderId));
    const transactionData = rows
      .filter((row) => row.entityType === 'transaction')
      .map((row) => row.data as unknown as NormalizedTransaction)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

    // Preview statuses can become stale if another import was rolled back or
    // committed, or if manual activity changed an existing lot. Re-detect
    // under the user lock before writing anything to the ledger.
    const detection = await detectExisting(
      userId,
      { source: sourceData, orders: orderData, transactions: transactionData },
      tx,
    );

    if (detection.errors.length > 0) {
      throw new ConflictException({
        code: 'IMPORT_CONFLICT',
        message: 'Import state changed since preview; re-preview the export',
        details: detection.errors,
      });
    }

    for (const order of orderData) {
      const decision = detection.orderDecisions.get(order.sourceId) ?? {
        status: 'pending' as const,
        error: null,
      };
      await markRow(importId, 'order', order.sourceId, decision.status, null, decision.error, tx);
    }

    for (const transaction of transactionData) {
      const decision = detection.transactionDecisions.get(transaction.sourceId) ?? {
        status: 'pending' as const,
        error: null,
      };
      await markRow(
        importId,
        'transaction',
        transaction.sourceId,
        decision.status,
        null,
        decision.error,
        tx,
      );
    }

    const refreshedSummary: ImportSummary = {
      ...summary,
      counts: {
        ...summary.counts,
        newOrders: detection.newOrders,
        updatedOrders: detection.updatedOrders,
        skippedOrders: detection.skippedOrders,
        newTransactions: detection.newTransactions,
        skippedTransactions: detection.skippedTransactions,
        newAssets: detection.newAssets,
        reusedAssets: detection.reusedAssets,
      },
      warnings: [
        ...summary.warnings,
        ...detection.warnings.filter((warning) => !summary.warnings.includes(warning)),
      ],
    };

    await tx.update(imports).set({ summary: refreshedSummary }).where(eq(imports.id, importId));

    const sourceRows = sourceData;
    const orderRows = orderData.filter(
      (order) => detection.orderDecisions.get(order.sourceId)?.status === 'pending',
    );
    const transactionRows = transactionData.filter(
      (transaction) =>
        detection.transactionDecisions.get(transaction.sourceId)?.status === 'pending',
    );

    const assetBySymbol = new Map<string, typeof assets.$inferSelect>();
    assetBySymbol.set('USDT', usdt);

    for (const source of sourceRows) {
      const asset = await ensureAsset(source, chain.id, tx);
      assetBySymbol.set(source.symbol, asset);
    }

    for (const order of orderRows) {
      if (!assetBySymbol.has(order.destinationSymbol)) {
        const asset = await ensureAsset(
          {
            symbol: order.destinationSymbol,
            name: order.destinationSymbol,
            coingeckoId: null,
            description: null,
            priceUsd: null,
            isStablecoin: false,
            sourceId: null,
            raw: {},
          },
          chain.id,
          tx,
        );
        assetBySymbol.set(order.destinationSymbol, asset);
      }
    }

    const observedAt = new Date();
    const pricedAssetIds = new Set<string>();

    for (const source of sourceRows) {
      const asset = assetBySymbol.get(source.symbol);

      if (!asset) throw new Error(`Asset ${source.symbol} was not created`);

      if (source.priceUsd && !asset.isCashEquivalent && !pricedAssetIds.has(asset.id)) {
        pricedAssetIds.add(asset.id);
        await tx.insert(prices).values({
          assetId: asset.id,
          priceUsd: usdString(decimal(source.priceUsd)),
          observedAt,
          source: NOTION,
          importId,
        });
      }

      await markRow(importId, 'source', source.sourceId, 'imported', null, null, tx);
    }

    const existingOrderTransactions = await loadExistingOrderTransactions(userId, orderRows, tx);
    const existingBuyTransactionIds = orderRows
      .map((order) => existingOrderTransactions.get(buySourceId(order.orderId)))
      .flatMap((row) => (row ? [row.id] : []));
    const existingGroupIds = [
      ...new Set(
        orderRows
          .map((order) => existingOrderTransactions.get(buySourceId(order.orderId)))
          .map((row) => row?.tradeGroupId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const groupRows =
      existingGroupIds.length === 0
        ? []
        : await tx.select().from(tradeGroups).where(inArray(tradeGroups.id, existingGroupIds));
    const groupById = new Map(groupRows.map((row) => [row.id, row]));
    const existingLotRows =
      existingBuyTransactionIds.length === 0
        ? []
        : await tx
            .select()
            .from(lots)
            .where(inArray(lots.acquisitionTransactionId, existingBuyTransactionIds))
            .for('update');
    const lotByBuyTransaction = new Map(
      existingLotRows.map((row) => [row.acquisitionTransactionId, row]),
    );

    for (const transaction of transactionRows) {
      await insertCashTransaction(
        userId,
        importId,
        wallet.id,
        external.id,
        usdt.id,
        transaction,
        tx,
      );
    }

    for (const order of orderRows) {
      const asset = assetBySymbol.get(order.destinationSymbol);

      if (!asset) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `Asset ${order.destinationSymbol} is not available`,
        });
      }

      const existingBuy = existingOrderTransactions.get(buySourceId(order.orderId));
      const existingSell = existingOrderTransactions.get(sellSourceId(order.orderId));

      if (existingBuy && existingSell) {
        continue;
      }
      if (existingSell && !existingBuy) {
        throw new ConflictException({
          code: 'IMPORT_CONFLICT',
          message: `Order ${order.orderId}: sell exists without buy`,
        });
      }

      if (existingBuy) {
        await reconcileExistingOrder(
          userId,
          importId,
          wallet.id,
          external.id,
          usdt.id,
          asset,
          order,
          existingBuy,
          groupById,
          lotByBuyTransaction,
          tx,
        );
        continue;
      }

      await insertNewOrder(userId, importId, wallet.id, external.id, usdt.id, asset, order, tx);
    }

    await assertNonNegativeWalletBalances(userId, tx);

    await tx
      .update(imports)
      .set({ status: 'committed', committedAt: new Date() })
      .where(eq(imports.id, importId));

    await deps.audit.log(
      {
        userId,
        action: 'import.notion_committed',
        entityType: 'import',
        entityId: importId,
        after: {
          totals: refreshedSummary.totals,
          counts: refreshedSummary.counts,
          control: refreshedSummary.control,
          valuation: refreshedSummary.valuation,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );
  });
}

async function requireAccount(
  userId: string,
  name: string,
  executor: DbExecutor,
): Promise<typeof accounts.$inferSelect> {
  const [account] = await executor
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.name, name)))
    .limit(1);

  if (!account) throw new Error(`Account ${name} is not configured`);
  return account;
}

async function ensureAsset(
  source: {
    symbol: string;
    name: string;
    coingeckoId: string | null;
    description: string | null;
    priceUsd: string | null;
    isStablecoin: boolean;
    sourceId: string | null;
    raw: Record<string, unknown>;
  },
  chainId: string,
  executor: DbExecutor,
): Promise<typeof assets.$inferSelect> {
  const [existing] = await executor
    .select()
    .from(assets)
    .where(and(eq(assets.chainId, chainId), eq(assets.symbol, source.symbol)))
    .limit(1);

  if (existing) return existing;

  const [created] = await executor
    .insert(assets)
    .values({
      chainId,
      symbol: source.symbol,
      name: source.name,
      coingeckoId: source.coingeckoId,
      decimals: 18,
      isStablecoin: source.isStablecoin,
      isCashEquivalent: source.isStablecoin,
      isVerified: false,
      sourceId: source.sourceId,
      dataQuality: QUALITY_FLAGS,
    })
    .returning();

  if (!created) throw new Error(`Failed to create asset ${source.symbol}`);
  return created;
}

async function loadExistingOrderTransactions(
  userId: string,
  orders: NormalizedOrder[],
  executor: DbExecutor,
): Promise<Map<string, typeof transactions.$inferSelect>> {
  const sourceIds = orders.flatMap((order) => [
    buySourceId(order.orderId),
    sellSourceId(order.orderId),
  ]);

  if (sourceIds.length === 0) return new Map();

  const rows = await executor
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.source, NOTION),
        inArray(transactions.sourceId, sourceIds),
      ),
    );

  return new Map(
    rows
      .filter((row): row is typeof row & { sourceId: string } => Boolean(row.sourceId))
      .map((row) => [row.sourceId, row]),
  );
}

async function assertNonNegativeWalletBalances(
  userId: string,
  executor: DbExecutor,
): Promise<void> {
  const balances = await executor
    .select({
      accountId: postings.accountId,
      assetId: postings.assetId,
      amount: sql<string>`coalesce(sum(${postings.amount}), 0)::text`,
    })
    .from(postings)
    .innerJoin(accounts, eq(postings.accountId, accounts.id))
    .where(and(eq(accounts.userId, userId), eq(accounts.type, 'wallet')))
    .groupBy(postings.accountId, postings.assetId);

  const bad = balances.find((row) => decimal(row.amount).isNegative());

  if (bad) {
    throw new BadRequestException({
      code: 'NEGATIVE_BALANCE',
      message: 'Import would leave a negative wallet balance',
      details: bad,
    });
  }
}
