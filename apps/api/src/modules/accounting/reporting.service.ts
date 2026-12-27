import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import {
  accounts,
  assets,
  chains,
  lotConsumptions,
  lots,
  portfolioEquityPoints,
  portfolioSnapshots,
  postings,
  settings as settingsTable,
  swapOrders,
  tradeGroups,
  transactions,
  type Database,
} from '@nexter/db';
import type {
  Asset as AssetContract,
  DashboardActivePositions,
  DashboardAllocation,
  DashboardDataQuality,
  DashboardPnl,
  DashboardRecentTrades,
  DashboardSummary,
  EquityCurve,
  EquityCurvePoint,
  EquitySeries,
  EquitySeriesRange,
  Position,
  PositionsResponse,
} from '@nexter/contracts';
import { DB } from '../../shared/db/db.module';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import { AccountingBootstrapService } from './accounting-bootstrap.service';
import { PricingService } from './pricing.service';
import { TradeGroupsService } from './trade-groups.service';
import { splitUnrealizedPnl } from './unrealized-split';
import { resolveTimezone } from './report-period';

export function hourlyEquityNote(firstBucketAt: Date | null): string {
  if (!firstBucketAt) {
    return 'Почасовые точки ещё не собраны: первая появится при ближайшем снимке капитала.';
  }
  return `Почасовые точки собираются с ${firstBucketAt.toISOString()}; показаны последние 24 часа.`;
}

export function groupMonthlyEquityPoints(points: EquityCurvePoint[]): EquityCurvePoint[] {
  const byMonth = new Map<string, EquityCurvePoint>();
  for (const point of points) {
    byMonth.set(point.date.slice(0, 7), point);
  }
  return [...byMonth.values()].sort((left, right) => left.date.localeCompare(right.date));
}

export function equitySeriesPlan(range: Exclude<EquitySeriesRange, 'hour'>): {
  lookbackDays: number | null;
  granularity: 'day' | 'month';
  note: string;
} {
  switch (range) {
    case 'week':
      return {
        lookbackDays: 7,
        granularity: 'day',
        note: 'Ежедневные снимки капитала за последние 7 дней.',
      };
    case 'day':
      return {
        lookbackDays: 30,
        granularity: 'day',
        note: 'Ежедневные снимки капитала за последние 30 дней.',
      };
    case 'quarter':
      return {
        lookbackDays: 90,
        granularity: 'day',
        note: 'Ежедневные снимки капитала за последние 90 дней.',
      };
    case 'month':
      return {
        lookbackDays: null,
        granularity: 'month',
        note: 'Последний дневной снимок каждого месяца.',
      };
  }
}

export function equitySeriesSince(
  range: Exclude<EquitySeriesRange, 'hour'>,
  now = new Date(),
): string {
  const plan = equitySeriesPlan(range);
  const from = new Date(now);
  if (plan.lookbackDays !== null) {
    from.setUTCDate(from.getUTCDate() - plan.lookbackDays);
  } else {
    from.setUTCMonth(from.getUTCMonth() - 12);
  }
  return from.toISOString().slice(0, 10);
}

@Injectable()
export class ReportingService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly bootstrap: AccountingBootstrapService,
    private readonly pricing: PricingService,
    private readonly tradeGroups: TradeGroupsService,
  ) {}

  async positions(userId: string): Promise<PositionsResponse> {
    await this.bootstrap.ensureDefaults(userId);

    const balanceRows = await this.db
      .select({
        assetId: postings.assetId,
        amount: sql<string>`coalesce(sum(${postings.amount}), 0)::text`,
      })
      .from(postings)
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(and(eq(accounts.userId, userId), eq(accounts.type, 'wallet')))
      .groupBy(postings.assetId);

    const assetIds = balanceRows.map((row) => row.assetId);
    const assetRows =
      assetIds.length === 0
        ? []
        : await this.db
            .select({ asset: assets, chainCode: chains.code })
            .from(assets)
            .innerJoin(chains, eq(assets.chainId, chains.id))
            .where(inArray(assets.id, assetIds));

    const assetById = new Map(assetRows.map((row) => [row.asset.id, row]));
    const priceByAsset = await this.pricing.latestForAssets(assetIds);
    const costRows = await this.db
      .select({
        assetId: lots.assetId,
        costBasis: sql<string>`coalesce(sum(${lots.remainingCostBasisUsd}), 0)::text`,
      })
      .from(lots)
      .where(eq(lots.userId, userId))
      .groupBy(lots.assetId);
    const costByAsset = new Map(costRows.map((row) => [row.assetId, row.costBasis]));

    let cashUsd = new Decimal(0);
    let positionsValueUsd = new Decimal(0);
    let unrealizedPnlUsd = new Decimal(0);
    const positions: Position[] = [];
    const missingPrices: string[] = [];

    for (const row of balanceRows) {
      const amount = decimal(row.amount);
      const assetRow = assetById.get(row.assetId);

      if (!assetRow || amount.isZero()) {
        continue;
      }

      const assetContract: AssetContract = {
        id: assetRow.asset.id,
        chainId: assetRow.asset.chainId,
        chainCode: assetRow.chainCode,
        symbol: assetRow.asset.symbol,
        name: assetRow.asset.name,
        decimals: assetRow.asset.decimals,
        contractAddress: assetRow.asset.contractAddress,
        coingeckoId: assetRow.asset.coingeckoId,
        logoUrl: assetRow.asset.logoUrl,
        isStablecoin: assetRow.asset.isStablecoin,
        isCashEquivalent: assetRow.asset.isCashEquivalent,
        isVerified: assetRow.asset.isVerified,
      };

      const price = priceByAsset.get(row.assetId);
      const priceValue = price ? decimal(price.priceUsd) : null;
      const costBasis = decimal(costByAsset.get(row.assetId) ?? '0');

      if (assetRow.asset.isCashEquivalent) {
        cashUsd = cashUsd.plus(decimal(usdString(amount)));
        continue;
      }

      const value = priceValue ? decimal(usdString(amount.mul(priceValue))) : null;
      const unrealized = value ? decimal(usdString(value.minus(costBasis))) : null;

      if (!priceValue) {
        missingPrices.push(assetRow.asset.symbol);
      } else {
        positionsValueUsd = positionsValueUsd.plus(value ?? 0);
        unrealizedPnlUsd = unrealizedPnlUsd.plus(unrealized ?? 0);
      }

      positions.push({
        asset: assetContract,
        amount: amount.toFixed(18),
        priceUsd: price?.priceUsd ?? null,
        change24hPct: price?.change24hPct ?? null,
        change7dPct: price?.change7dPct ?? null,
        change30dPct: price?.change30dPct ?? null,
        change1yPct: price?.change1yPct ?? null,
        priceUpdatedAt: price?.changedAt.toISOString() ?? null,
        priceFetchedAt: price?.fetchedAt.toISOString() ?? null,
        priceSource: price?.source ?? null,
        valueUsd: value ? usdString(value) : null,
        avgCostUsd: amount.gt(0) ? usdString(costBasis.div(amount)) : null,
        costBasisUsd: usdString(costBasis),
        unrealizedPnlUsd: unrealized ? usdString(unrealized) : null,
        isCashEquivalent: false,
      });
    }

    return {
      positions,
      cashUsd: usdString(cashUsd),
      positionsValueUsd: usdString(positionsValueUsd),
      equityUsd: usdString(cashUsd.plus(positionsValueUsd)),
      missingPrices,
    };
  }

  async position(userId: string, assetId: string): Promise<Position> {
    await this.bootstrap.ensureDefaults(userId);

    const [assetRow] = await this.db
      .select({ asset: assets, chainCode: chains.code })
      .from(assets)
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(eq(assets.id, assetId))
      .limit(1);

    if (!assetRow) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Position not found' });
    }

    const assetContract: AssetContract = {
      id: assetRow.asset.id,
      chainId: assetRow.asset.chainId,
      chainCode: assetRow.chainCode,
      symbol: assetRow.asset.symbol,
      name: assetRow.asset.name,
      decimals: assetRow.asset.decimals,
      contractAddress: assetRow.asset.contractAddress,
      coingeckoId: assetRow.asset.coingeckoId,
      logoUrl: assetRow.asset.logoUrl,
      isStablecoin: assetRow.asset.isStablecoin,
      isCashEquivalent: assetRow.asset.isCashEquivalent,
      isVerified: assetRow.asset.isVerified,
    };

    if (assetRow.asset.isCashEquivalent) {
      const [balance] = await this.db
        .select({
          amount: sql<string>`coalesce(sum(${postings.amount}), 0)::text`,
        })
        .from(postings)
        .innerJoin(accounts, eq(postings.accountId, accounts.id))
        .where(
          and(
            eq(accounts.userId, userId),
            eq(accounts.type, 'wallet'),
            eq(postings.assetId, assetId),
          ),
        );
      const amount = decimal(balance?.amount ?? '0');

      return {
        asset: assetContract,
        amount: amount.toFixed(18),
        priceUsd: '1.00000000',
        change24hPct: '0.0000',
        change7dPct: '0.0000',
        change30dPct: '0.0000',
        change1yPct: '0.0000',
        priceUpdatedAt: null,
        priceFetchedAt: null,
        priceSource: 'stablecoin',
        valueUsd: usdString(amount),
        avgCostUsd: '1.00000000',
        costBasisUsd: usdString(amount),
        unrealizedPnlUsd: '0.00000000',
        isCashEquivalent: true,
      };
    }

    const result = await this.positions(userId);
    const position = result.positions.find((item) => item.asset.id === assetId);

    if (!position) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Position not found' });
    }

    return position;
  }

  async dashboard(userId: string): Promise<DashboardSummary> {
    const positions = await this.positions(userId);
    const realized = await this.realizedPnl(userId);
    const income = await this.income(userId);
    const adjustments = await this.adjustments(userId);
    const fees = await this.fees(userId);
    const unrealized = positions.positions.reduce(
      (total, position) => total.plus(decimal(position.unrealizedPnlUsd ?? '0')),
      new Decimal(0),
    );
    const netDeposits = await this.netDeposits(userId);
    const deposits = await this.deposits(userId);
    const closedPnl24h = await this.closedPnl24h(userId);
    const closedPnlToday = await this.closedPnlToday(userId);
    const lastPriceUpdatedAt = positions.positions.reduce<string | null>(
      (latest, position) =>
        position.priceUpdatedAt && (!latest || position.priceUpdatedAt > latest)
          ? position.priceUpdatedAt
          : latest,
      null,
    );
    const lastPriceFetchedAt = positions.positions.reduce<string | null>(
      (latest, position) =>
        position.priceFetchedAt && (!latest || position.priceFetchedAt > latest)
          ? position.priceFetchedAt
          : latest,
      null,
    );

    const cashRows = await this.db
      .select({
        assetId: assets.id,
        symbol: assets.symbol,
        chainCode: chains.code,
        amount: sql<string>`coalesce(sum(${postings.amount}), 0)::text`,
      })
      .from(postings)
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .innerJoin(assets, eq(postings.assetId, assets.id))
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(
        and(
          eq(accounts.userId, userId),
          eq(accounts.type, 'wallet'),
          eq(assets.isCashEquivalent, true),
        ),
      )
      .groupBy(assets.id, assets.symbol, chains.code)
      .having(sql`coalesce(sum(${postings.amount}), 0) <> 0`);

    const cashByAsset = cashRows
      .map((row) => ({
        assetId: row.assetId,
        symbol: row.symbol,
        chainCode: row.chainCode,
        amount: decimal(row.amount).toFixed(18),
        valueUsd: usdString(decimal(row.amount)),
      }))
      .sort((a, b) => decimal(b.valueUsd).comparedTo(decimal(a.valueUsd)));

    const groupPnlRows = await this.db
      .select({
        groupId: lots.tradeGroupId,
        total: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .where(and(eq(lots.userId, userId), isNotNull(lots.tradeGroupId)))
      .groupBy(lots.tradeGroupId);

    let grossProfit = new Decimal(0);
    let grossLoss = new Decimal(0);
    let winningTrades = 0;
    let losingTrades = 0;

    for (const row of groupPnlRows) {
      const value = decimal(row.total);

      if (value.gt(0)) {
        grossProfit = grossProfit.plus(value);
        winningTrades += 1;
      } else if (value.lt(0)) {
        grossLoss = grossLoss.plus(value.abs());
        losingTrades += 1;
      }
    }

    // Split by trade group, not by net token position. One token can contain
    // both a winning and a losing lot; netting them at asset level hides the
    // winner from the dashboard's positive-unrealized card.
    const groupUnrealizedRows = await this.db
      .select({
        groupId: lots.tradeGroupId,
        assetId: lots.assetId,
        remainingAmount: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
        remainingCostBasisUsd: sql<string>`coalesce(sum(${lots.remainingCostBasisUsd}), 0)::text`,
      })
      .from(lots)
      .innerJoin(tradeGroups, eq(lots.tradeGroupId, tradeGroups.id))
      .where(
        and(
          eq(lots.userId, userId),
          inArray(tradeGroups.status, ['open', 'partial']),
          sql`${lots.remainingAmount} > 0`,
        ),
      )
      .groupBy(lots.tradeGroupId, lots.assetId);

    const groupAssetIds = [...new Set(groupUnrealizedRows.map((row) => row.assetId))];
    const groupPriceByAsset = await this.pricing.latestForAssets(groupAssetIds);
    const groupUnrealized = groupUnrealizedRows.map((row) => {
      const quote = groupPriceByAsset.get(row.assetId);
      if (!quote) return null;
      const value = decimal(row.remainingAmount).mul(decimal(quote.priceUsd));
      return value.minus(decimal(row.remainingCostBasisUsd)).toFixed(8);
    });
    const groupedAssetIds = new Set(groupUnrealizedRows.map((row) => row.assetId));
    const standalonePositions = positions.positions.filter(
      (position) => !groupedAssetIds.has(position.asset.id),
    );
    const groupSplit = splitUnrealizedPnl(groupUnrealized);
    const standaloneSplit = splitUnrealizedPnl(
      standalonePositions.map((position) => position.unrealizedPnlUsd),
    );
    const positiveUnrealized = groupSplit.positive.plus(standaloneSplit.positive);
    const negativeUnrealized = groupSplit.negative.plus(standaloneSplit.negative);

    const [gasRow] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${swapOrders.networkFeeUsd}), 0)::text`,
      })
      .from(swapOrders)
      .where(and(eq(swapOrders.userId, userId), eq(swapOrders.status, 'CONFIRMED')));

    const totalPnl = realized.plus(unrealized).plus(income).plus(adjustments).minus(fees);
    const roiPct = netDeposits.gt(0) ? totalPnl.div(netDeposits).mul(100).toFixed(2) : null;
    const totalTrades = winningTrades + losingTrades;
    const profitFactor = grossLoss.gt(0) ? grossProfit.div(grossLoss).toFixed(4) : null;
    const winRatePct =
      totalTrades > 0 ? new Decimal(winningTrades).div(totalTrades).mul(100).toFixed(2) : null;

    return {
      cashUsd: positions.cashUsd,
      cashByAsset,
      positionsValueUsd: positions.positionsValueUsd,
      equityUsd: positions.equityUsd,
      closedPnl24hUsd: usdString(closedPnl24h),
      closedPnlTodayUsd: usdString(closedPnlToday),
      priceUpdatedAt: lastPriceUpdatedAt,
      priceFetchedAt: lastPriceFetchedAt,
      depositsUsd: usdString(deposits),
      netDepositsUsd: usdString(netDeposits),
      incomeUsd: usdString(income),
      adjustmentsUsd: usdString(adjustments),
      feesUsd: usdString(fees),
      gasUsd: usdString(decimal(gasRow?.total ?? '0')),
      realizedPnlUsd: usdString(realized),
      unrealizedPnlUsd: usdString(unrealized),
      positiveUnrealizedUsd: usdString(positiveUnrealized),
      negativeUnrealizedUsd: usdString(negativeUnrealized),
      grossProfitUsd: usdString(grossProfit),
      grossLossUsd: usdString(grossLoss),
      profitFactor,
      winningTrades,
      losingTrades,
      winRatePct,
      totalPnlUsd: usdString(totalPnl),
      roiPct,
      activePositionsCount: positions.positions.length,
      missingPrices: positions.missingPrices,
    };
  }

  async allocation(userId: string): Promise<DashboardAllocation> {
    const positions = await this.positions(userId);
    const total = decimal(positions.equityUsd);
    const slices: DashboardAllocation['slices'] = [];

    if (decimal(positions.cashUsd).gt(0)) {
      slices.push({
        key: 'cash',
        label: 'USDT / cash',
        kind: 'cash',
        valueUsd: positions.cashUsd,
        percent: total.gt(0) ? decimal(positions.cashUsd).div(total).mul(100).toFixed(2) : '0.00',
      });
    }

    for (const position of positions.positions) {
      if (!position.valueUsd || decimal(position.valueUsd).lte(0)) continue;

      slices.push({
        key: position.asset.id,
        label: position.asset.symbol,
        kind: 'asset',
        valueUsd: position.valueUsd,
        percent: total.gt(0) ? decimal(position.valueUsd).div(total).mul(100).toFixed(2) : '0.00',
      });
    }

    slices.sort((a, b) => decimal(b.valueUsd).comparedTo(decimal(a.valueUsd)));

    return {
      totalUsd: positions.equityUsd,
      slices,
      missingPrices: positions.missingPrices,
    };
  }

  async pnlByMonth(userId: string): Promise<DashboardPnl> {
    const [settingsRow] = await this.db
      .select()
      .from(settingsTable)
      .where(eq(settingsTable.userId, userId))
      .limit(1);
    const configuredTimezone = settingsRow?.timezone ?? 'Europe/Minsk';
    let timezone = 'Europe/Minsk';

    try {
      new Intl.DateTimeFormat('en-US', { timeZone: configuredTimezone }).format();
      timezone = configuredTimezone;
    } catch {
      timezone = 'Europe/Minsk';
    }

    // Use a validated literal so the SELECT and GROUP BY expressions are
    // syntactically identical (separate bind placeholders are not).
    const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
    const monthExpression = sql<string>`to_char(date_trunc('month', ${transactions.occurredAt} AT TIME ZONE ${timezoneLiteral}), 'YYYY-MM')`;
    const monthGroup = sql`date_trunc('month', ${transactions.occurredAt} AT TIME ZONE ${timezoneLiteral})`;

    const realizedRows = await this.db
      .select({
        month: monthExpression,
        total: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .innerJoin(transactions, eq(lotConsumptions.disposalTransactionId, transactions.id))
      .where(eq(lots.userId, userId))
      .groupBy(monthGroup);

    const cashRows = await this.db
      .select({
        month: monthExpression,
        type: transactions.type,
        total: sql<string>`coalesce(sum(${postings.usdValue}), 0)::text`,
      })
      .from(postings)
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.type, 'wallet'),
          inArray(transactions.type, ['income', 'adjustment']),
        ),
      )
      .groupBy(monthGroup, transactions.type);

    const feeRows = await this.db
      .select({
        month: monthExpression,
        total: sql<string>`coalesce(sum(${transactions.feesUsd}), 0)::text`,
      })
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .groupBy(monthGroup);

    const months = new Map<
      string,
      { realized: Decimal; income: Decimal; adjustments: Decimal; fees: Decimal }
    >();

    const bucket = (month: string) => {
      const existing = months.get(month);
      if (existing) return existing;

      const created = {
        realized: new Decimal(0),
        income: new Decimal(0),
        adjustments: new Decimal(0),
        fees: new Decimal(0),
      };
      months.set(month, created);
      return created;
    };

    for (const row of realizedRows) bucket(row.month).realized = decimal(row.total);
    for (const row of cashRows) {
      const entry = bucket(row.month);
      if (row.type === 'income') entry.income = entry.income.plus(row.total);
      else entry.adjustments = entry.adjustments.plus(row.total);
    }
    for (const row of feeRows) bucket(row.month).fees = decimal(row.total);

    return {
      months: [...months.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, value]) => ({
          month,
          realizedUsd: usdString(value.realized),
          incomeUsd: usdString(value.income),
          adjustmentsUsd: usdString(value.adjustments),
          feesUsd: usdString(value.fees),
          totalUsd: usdString(
            value.realized.plus(value.income).plus(value.adjustments).minus(value.fees),
          ),
        })),
    };
  }

  async activePositions(userId: string): Promise<DashboardActivePositions> {
    const positions = await this.positions(userId);
    return {
      positions: positions.positions,
      missingPrices: positions.missingPrices,
    };
  }

  async recentTrades(userId: string): Promise<DashboardRecentTrades> {
    const result = await this.tradeGroups.list(userId, { limit: 5 });
    return { data: result.data };
  }

  async dataQuality(userId: string): Promise<DashboardDataQuality> {
    const positions = await this.positions(userId);
    const assetRows = await this.db.select().from(assets);
    const transactionRows = await this.db
      .select({
        id: transactions.id,
        source: transactions.source,
        sourceId: transactions.sourceId,
        dataQuality: transactions.dataQuality,
      })
      .from(transactions)
      .where(eq(transactions.userId, userId));

    const unverifiedAssets = assetRows
      .filter((asset) => !asset.isVerified)
      .map((asset) => asset.symbol);
    const unknownChain = assetRows
      .filter((asset) => asset.dataQuality.chainKnown === false)
      .map((asset) => asset.symbol);
    const unknownContract = assetRows
      .filter((asset) => asset.dataQuality.contractKnown === false)
      .map((asset) => asset.symbol);
    const missingGas = transactionRows
      .filter((row) => row.dataQuality.networkFeeIncluded === false)
      .map((row) => row.sourceId ?? row.id);
    const unreconciled = transactionRows
      .filter((row) => row.dataQuality.reconciled === false)
      .map((row) => row.sourceId ?? row.id);

    const negativeRows = await this.db
      .select({
        accountId: accounts.id,
        accountName: accounts.name,
        assetId: assets.id,
        symbol: assets.symbol,
        amount: sql<string>`coalesce(sum(${postings.amount}), 0)::text`,
      })
      .from(postings)
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .innerJoin(assets, eq(postings.assetId, assets.id))
      .where(and(eq(accounts.userId, userId), eq(accounts.type, 'wallet')))
      .groupBy(accounts.id, accounts.name, assets.id, assets.symbol)
      .having(sql`sum(${postings.amount}) < 0`);

    const issues: DashboardDataQuality['issues'] = [];
    const addIssue = (
      code: string,
      label: string,
      severity: 'info' | 'warning' | 'error',
      values: string[],
    ) => {
      if (values.length === 0) return;
      issues.push({
        code,
        label,
        severity,
        count: values.length,
        details: values.slice(0, 20),
      });
    };

    addIssue(
      'negative_balances',
      'Отрицательные балансы кошельков',
      'error',
      negativeRows.map((row) => `${row.accountName}: ${row.symbol} ${row.amount}`),
    );
    addIssue('missing_prices', 'Нет цены для активов', 'warning', positions.missingPrices);
    addIssue('unverified_assets', 'Непроверенные активы', 'warning', unverifiedAssets);
    addIssue(
      'unknown_chain',
      'Неизвестная сеть у импортированных активов',
      'warning',
      unknownChain,
    );
    addIssue(
      'unknown_contract',
      'Неизвестный контракт у импортированных активов',
      'warning',
      unknownContract,
    );
    addIssue('missing_gas', 'Не указан сетевой сбор', 'warning', missingGas);
    addIssue('unreconciled', 'Не сверено с ончейн-данными', 'info', unreconciled);

    return {
      issues,
      missingPrices: positions.missingPrices,
      unverifiedAssets,
      negativeBalances: negativeRows,
    };
  }

  async equityCurve(userId: string): Promise<EquityCurve> {
    const snapshots = await this.db
      .select()
      .from(portfolioSnapshots)
      .where(eq(portfolioSnapshots.userId, userId))
      .orderBy(asc(portfolioSnapshots.snapshotDate));

    if (snapshots.length > 0) {
      return {
        valuation: 'daily-snapshots',
        note: 'Ежедневные снимки капитала. История до первого снимка не пересчитывается.',
        points: snapshots.map((row) => ({
          date: new Date(`${row.snapshotDate}T00:00:00.000Z`).toISOString(),
          cashUsd: row.cashUsd,
          positionsValueUsd: row.positionsValueUsd,
          equityUsd: row.equityUsd,
        })),
      };
    }

    const rows = await this.db
      .select({
        assetId: postings.assetId,
        amount: postings.amount,
        occurredAt: transactions.occurredAt,
        isCashEquivalent: assets.isCashEquivalent,
      })
      .from(postings)
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(assets, eq(postings.assetId, assets.id))
      .where(and(eq(accounts.userId, userId), eq(accounts.type, 'wallet')))
      .orderBy(transactions.occurredAt, transactions.createdAt);

    if (rows.length === 0) {
      return {
        valuation: 'current-prices',
        note: 'Нет проводок для построения кривой.',
        points: [],
      };
    }

    const nonCashAssetIds = [
      ...new Set(rows.filter((row) => !row.isCashEquivalent).map((row) => row.assetId)),
    ];
    const priceByAsset = await this.pricing.latestForAssets(nonCashAssetIds);
    const balances = new Map<string, Decimal>();
    let cursor = 0;
    const points: EquityCurve['points'] = [];
    const now = new Date();
    const first = rows[0]?.occurredAt ?? now;
    const earliestStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 35, 1));
    const start = first.getTime() < earliestStart.getTime() ? earliestStart : first;
    let year = start.getUTCFullYear();
    let month = start.getUTCMonth();

    while (points.length < 36) {
      const monthEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
      const isCurrentPoint = monthEnd.getTime() >= now.getTime();
      const pointDate = isCurrentPoint ? now : monthEnd;

      // The current point represents the current ledger state. Some imported
      // date-only closes are normalized to end of day and can be a few hours
      // ahead of the clock; include all recorded postings for "now".
      while (
        cursor < rows.length &&
        (isCurrentPoint || (rows[cursor]?.occurredAt.getTime() ?? 0) <= pointDate.getTime())
      ) {
        const row = rows[cursor];
        if (!row) break;
        balances.set(row.assetId, (balances.get(row.assetId) ?? new Decimal(0)).plus(row.amount));
        cursor += 1;
      }

      let cash = new Decimal(0);
      let positionsValue = new Decimal(0);

      for (const [assetId, amount] of balances) {
        const row = rows.find((item) => item.assetId === assetId);
        if (row?.isCashEquivalent) {
          cash = cash.plus(decimal(usdString(amount)));
          continue;
        }
        const price = priceByAsset.get(assetId);
        if (price) {
          positionsValue = positionsValue.plus(
            decimal(usdString(amount.mul(decimal(price.priceUsd)))),
          );
        }
      }

      points.push({
        date: pointDate.toISOString(),
        cashUsd: usdString(cash),
        positionsValueUsd: usdString(positionsValue),
        equityUsd: usdString(cash.plus(positionsValue)),
      });

      if (monthEnd.getTime() >= now.getTime()) break;
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }

    return {
      valuation: 'current-prices',
      note: 'Исторические остатки оценены по текущим ценам; точная историческая переоценка появится после ежедневных снимков.',
      points,
    };
  }

  async equitySeries(userId: string, range: EquitySeriesRange): Promise<EquitySeries> {
    if (range === 'hour') {
      const from = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [firstPoint] = await this.db
        .select({ bucketAt: portfolioEquityPoints.bucketAt })
        .from(portfolioEquityPoints)
        .where(eq(portfolioEquityPoints.userId, userId))
        .orderBy(asc(portfolioEquityPoints.bucketAt))
        .limit(1);
      const rows = await this.db
        .select()
        .from(portfolioEquityPoints)
        .where(
          and(eq(portfolioEquityPoints.userId, userId), gte(portfolioEquityPoints.bucketAt, from)),
        )
        .orderBy(asc(portfolioEquityPoints.bucketAt));

      const points = rows.map((row) => ({
        date: row.bucketAt.toISOString(),
        cashUsd: row.cashUsd,
        positionsValueUsd: row.positionsValueUsd,
        equityUsd: row.equityUsd,
      }));
      return {
        range,
        granularity: 'hour',
        valuation: 'hourly-points',
        note:
          points.length > 0
            ? hourlyEquityNote(firstPoint?.bucketAt ?? null)
            : firstPoint
              ? `Почасовые точки собираются с ${firstPoint.bucketAt.toISOString()}; за последние 24 часа точек нет.`
              : hourlyEquityNote(null),
        points,
      };
    }

    const plan = equitySeriesPlan(range);
    const from = equitySeriesSince(range);
    const rows = await this.db
      .select()
      .from(portfolioSnapshots)
      .where(and(eq(portfolioSnapshots.userId, userId), gte(portfolioSnapshots.snapshotDate, from)))
      .orderBy(asc(portfolioSnapshots.snapshotDate));

    if (rows.length === 0) {
      const point = await this.currentEquityPoint(userId);
      return {
        range,
        granularity: plan.granularity,
        valuation: 'daily-snapshots',
        note: 'Снимков пока нет: показана текущая оценка капитала.',
        points: [point],
      };
    }

    const points = rows.map((row) => ({
      date: row.capturedAt.toISOString(),
      cashUsd: row.cashUsd,
      positionsValueUsd: row.positionsValueUsd,
      equityUsd: row.equityUsd,
    }));

    return {
      range,
      granularity: plan.granularity,
      valuation: 'daily-snapshots',
      note: plan.note,
      points: range === 'month' ? groupMonthlyEquityPoints(points) : points,
    };
  }

  private async currentEquityPoint(userId: string): Promise<EquityCurvePoint> {
    const positions = await this.positions(userId);
    return {
      date: new Date().toISOString(),
      cashUsd: positions.cashUsd,
      positionsValueUsd: positions.positionsValueUsd,
      equityUsd: positions.equityUsd,
    };
  }

  private async realizedPnl(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .where(eq(lots.userId, userId));

    return decimal(row?.total ?? '0');
  }

  private async income(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${postings.usdValue}), 0)::text`,
      })
      .from(postings)
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.type, 'wallet'),
          eq(transactions.type, 'income'),
        ),
      );

    return decimal(row?.total ?? '0');
  }

  private async adjustments(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${postings.usdValue}), 0)::text`,
      })
      .from(postings)
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.type, 'wallet'),
          eq(transactions.type, 'adjustment'),
        ),
      );

    return decimal(row?.total ?? '0');
  }

  private async fees(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${transactions.feesUsd}), 0)::text`,
      })
      .from(transactions)
      .where(eq(transactions.userId, userId));

    return decimal(row?.total ?? '0');
  }

  private async netDeposits(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${postings.usdValue}), 0)::text`,
      })
      .from(postings)
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.type, 'wallet'),
          inArray(transactions.type, ['deposit', 'withdrawal']),
        ),
      );

    return decimal(row?.total ?? '0');
  }

  private async closedPnl24h(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .innerJoin(tradeGroups, eq(lots.tradeGroupId, tradeGroups.id))
      .where(
        and(
          eq(lots.userId, userId),
          eq(tradeGroups.status, 'closed'),
          sql`${tradeGroups.closedAt} >= now() - interval '24 hours'`,
        ),
      );

    return decimal(row?.total ?? '0');
  }

  private async closedPnlToday(userId: string): Promise<Decimal> {
    const [settingsRow] = await this.db
      .select({ timezone: settingsTable.timezone })
      .from(settingsTable)
      .where(eq(settingsTable.userId, userId))
      .limit(1);
    const timezone = resolveTimezone(settingsRow?.timezone);
    const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .innerJoin(tradeGroups, eq(lots.tradeGroupId, tradeGroups.id))
      .where(
        and(
          eq(lots.userId, userId),
          eq(tradeGroups.status, 'closed'),
          sql`${tradeGroups.closedAt} >= date_trunc('day', now() at time zone ${timezoneLiteral}) at time zone ${timezoneLiteral}`,
        ),
      );

    return decimal(row?.total ?? '0');
  }

  private async deposits(userId: string): Promise<Decimal> {
    const [row] = await this.db
      .select({
        total: sql<string>`coalesce(sum(${postings.usdValue}), 0)::text`,
      })
      .from(postings)
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.type, 'wallet'),
          eq(transactions.type, 'deposit'),
        ),
      );

    return decimal(row?.total ?? '0');
  }
}
