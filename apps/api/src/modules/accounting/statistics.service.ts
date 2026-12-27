import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  lte,
  sql,
  type SQL,
  type SQLWrapper,
} from 'drizzle-orm';
import {
  accounts,
  assets,
  lotConsumptions,
  lots,
  portfolioEquityPoints,
  portfolioSnapshots,
  postings,
  swapOrders,
  tradeGroups,
  transactions,
  type Database,
} from '@nexter/db';
import type {
  StatisticsAsset,
  StatisticsBucket,
  StatisticsComparison,
  StatisticsEquityPoint,
  StatisticsPreset,
  StatisticsResponse,
  StatisticsSummary,
  StatisticsTradeRecord,
} from '@nexter/contracts';
import { DB } from '../../shared/db/db.module';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import {
  daysBetweenIso,
  isoDateInTimeZone,
  resolveOwnerTimezone,
  resolveReportPeriod,
  shiftIsoDate,
  statisticsPresetBounds,
} from './report-period';
import { ReportingService } from './reporting.service';
import { ReportsService } from './reports.service';

interface BucketDef {
  key: string;
  label: string;
}

interface BucketAcc {
  def: BucketDef;
  realized: Decimal;
  fees: Decimal;
  gas: Decimal;
  deposits: Decimal;
  withdrawals: Decimal;
  income: Decimal;
  adjustments: Decimal;
  groupIds: Set<string>;
}

interface GranularityPlan {
  granularity: 'hour' | 'day' | 'month';
  defs: BucketDef[];
  indexFor: (key: string) => number;
}

interface RawEquityPoint {
  at: Date;
  date: string;
  displayTimezone: string;
  source: 'hourly' | 'snapshot' | 'curve';
  cashUsd: string;
  positionsValueUsd: string;
  equityUsd: string;
}

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
const WEEKDAYS_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

function utcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function dayShort(value: string): string {
  return String(utcDate(value).getUTCDate()).padStart(2, '0');
}

function monthShort(value: string): string {
  return MONTHS_SHORT[utcDate(value).getUTCMonth()] ?? '';
}

function monthKey(value: string): string {
  return value.slice(0, 7);
}

function buildBucketPlan(
  preset: StatisticsPreset,
  from: string,
  to: string,
  timezone: string,
  now: Date,
): GranularityPlan {
  if (preset === 'day') {
    const hourPart = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      hour12: false,
    })
      .format(now)
      .slice(0, 2);
    const currentHour = Number(hourPart) % 24;
    const lastBlock = Math.min(5, Math.max(0, Math.floor(currentHour / 4)));
    const defs: BucketDef[] = [];
    for (let index = 0; index <= lastBlock; index += 1) {
      defs.push({
        key: String(index),
        label: `${String(index * 4).padStart(2, '0')}–${String(index * 4 + 4).padStart(2, '0')}`,
      });
    }
    return {
      granularity: 'hour',
      defs,
      indexFor: (key) => {
        const hour = Number(key.slice(11, 13));
        return Number.isFinite(hour) ? Math.min(lastBlock, Math.max(0, Math.floor(hour / 4))) : -1;
      },
    };
  }
  if (preset === 'week') {
    const defs: BucketDef[] = [];
    for (let index = 0; index < 7; index += 1) {
      const date = shiftIsoDate(from, index);
      const weekday = WEEKDAYS_SHORT[utcDate(date).getUTCDay()] ?? '';
      defs.push({ key: date, label: `${weekday} ${Number(date.slice(8, 10))}` });
    }
    return {
      granularity: 'day',
      defs,
      indexFor: (key) => daysBetweenIso(from, key),
    };
  }
  if (preset === 'month') {
    const defs: BucketDef[] = [];
    for (let index = 0; index < 10; index += 1) {
      const start = shiftIsoDate(from, index * 3);
      const end = shiftIsoDate(from, Math.min(29, index * 3 + 2));
      const singleMonth = monthKey(start) === monthKey(end);
      defs.push({
        key: String(index),
        label: singleMonth
          ? `${Number(dayShort(start))}–${Number(dayShort(end))} ${monthShort(end)}`
          : `${Number(dayShort(start))} ${monthShort(start)}–${Number(dayShort(end))} ${monthShort(end)}`,
      });
    }
    return {
      granularity: 'day',
      defs,
      indexFor: (key) => Math.floor(daysBetweenIso(from, key) / 3),
    };
  }
  const defs: BucketDef[] = [];
  const indexByMonth = new Map<string, number>();
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  let year = fromYear ?? 1970;
  let month = fromMonth ?? 1;
  const endYear = toYear ?? year;
  const endMonth = toMonth ?? 12;
  const sameYear = (fromYear ?? 0) === (toYear ?? 0);
  while (year < endYear || (year === endYear && month <= endMonth)) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const label =
      preset === 'ytd' || sameYear
        ? (MONTHS_SHORT[month - 1] ?? '')
        : `${MONTHS_SHORT[month - 1] ?? ''} ${String(year).slice(2)}`;
    indexByMonth.set(key, defs.length);
    defs.push({ key, label });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return {
    granularity: 'month',
    defs,
    indexFor: (key) => indexByMonth.get(key) ?? -1,
  };
}

@Injectable()
export class StatisticsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly reports: ReportsService,
    private readonly reporting: ReportingService,
  ) {}

  async statistics(userId: string, preset: StatisticsPreset): Promise<StatisticsResponse> {
    const timezone = await resolveOwnerTimezone(this.db, userId);
    const now = new Date();
    const bounds = statisticsPresetBounds(preset, timezone, now);
    let from = bounds.from;
    const to = bounds.to;
    if (preset === 'all' && from === null) {
      const earliest = await this.earliestTransactionDate(userId, timezone);
      from = earliest && to && earliest <= to ? earliest : null;
    }

    const reportOptions = { allowLongRange: preset === 'all' };
    const instants = await resolveReportPeriod(
      this.db,
      userId,
      from ?? undefined,
      to ?? undefined,
      reportOptions,
    );
    const bucketPlan =
      from && to
        ? buildBucketPlan(preset, from, to, timezone, now)
        : { granularity: 'month' as const, defs: [], indexFor: () => -1 };
    const [report, previousReport, bucketData, equity, activeDays] = await Promise.all([
      this.reports.report(userId, { from: from ?? undefined, to: to ?? undefined }, reportOptions),
      bounds.prev ? this.reports.report(userId, bounds.prev) : Promise.resolve(null),
      this.buildBuckets(userId, preset, bucketPlan, instants, timezone),
      this.buildEquity(userId, preset, from, to, instants, timezone, now),
      this.activeDays(userId, instants, timezone),
    ]);

    const currentVolume = this.volumeOf(report.byAsset);
    const previousVolume = previousReport ? this.volumeOf(previousReport.byAsset) : null;

    const base = report.summary;
    const realized = decimal(base.realizedPnlUsd);
    const grossProfit = decimal(base.grossProfitUsd);
    const grossLoss = decimal(base.grossLossUsd);
    const tradesCount = base.tradesCount;
    const winningTrades = base.winningTrades;
    const losingTrades = base.losingTrades;

    const totalAbsRealized = report.byAsset.reduce(
      (sum, item) => sum.plus(decimal(item.realizedPnlUsd).abs()),
      new Decimal(0),
    );
    const byAsset: StatisticsAsset[] = report.byAsset.map((item) => {
      const trades = item.winningTrades + item.losingTrades;
      return {
        ...item,
        sharePct: totalAbsRealized.gt(0)
          ? decimal(item.realizedPnlUsd).abs().div(totalAbsRealized).mul(100).toFixed(2)
          : '0.00',
        winRatePct:
          trades > 0 ? new Decimal(item.winningTrades).div(trades).mul(100).toFixed(2) : null,
      };
    });

    const groupStats = bucketData.groupStats;
    const bestGroup = groupStats.length
      ? groupStats.reduce((best, item) => (item.realized.gt(best.realized) ? item : best))
      : null;
    const worstGroup = groupStats.length
      ? groupStats.reduce((worst, item) => (item.realized.lt(worst.realized) ? item : worst))
      : null;
    const holdingGroups = groupStats.filter((item) => item.openedAt !== null);
    const averageHoldingDays =
      holdingGroups.length > 0
        ? holdingGroups
            .reduce(
              (sum, item) =>
                sum.plus(
                  Math.max(
                    0,
                    (item.lastAt.getTime() - (item.openedAt as Date).getTime()) / 86_400_000,
                  ),
                ),
              new Decimal(0),
            )
            .div(holdingGroups.length)
            .toFixed(2)
        : null;

    const summary: StatisticsSummary = {
      ...base,
      volumeUsd: usdString(currentVolume),
      averageWinUsd: winningTrades > 0 ? usdString(grossProfit.div(winningTrades)) : null,
      averageLossUsd: losingTrades > 0 ? usdString(grossLoss.div(losingTrades)) : null,
      expectancyUsd: tradesCount > 0 ? usdString(realized.div(tradesCount)) : null,
      averageHoldingDays,
      activeDays,
      maxDrawdownPct: equity.maxDrawdownPct,
      capitalStartUsd: equity.capitalStartUsd,
      capitalEndUsd: equity.capitalEndUsd,
      bestTrade: this.tradeRecord(bestGroup),
      worstTrade: this.tradeRecord(worstGroup),
    };

    const comparison: StatisticsComparison | null = previousReport
      ? this.buildComparison(
          base,
          previousReport.summary,
          currentVolume,
          previousVolume ?? new Decimal(0),
          previousReport.period.from ?? bounds.prev?.from ?? '',
          previousReport.period.to ?? bounds.prev?.to ?? '',
        )
      : null;

    return {
      preset,
      period: report.period,
      comparisonPeriod:
        previousReport && previousReport.period.from && previousReport.period.to
          ? { from: previousReport.period.from, to: previousReport.period.to }
          : null,
      summary,
      comparison,
      series: {
        equity: equity.points,
        buckets: bucketData.buckets,
      },
      byAsset,
      operations: report.operations,
    };
  }

  private volumeOf(byAsset: Array<{ proceedsUsd: string }>): Decimal {
    return byAsset.reduce((sum, item) => sum.plus(decimal(item.proceedsUsd)), new Decimal(0));
  }

  private tradeRecord(
    group: {
      tradeGroupId: string;
      symbol: string;
      realized: Decimal;
      proceeds: Decimal;
      costBasis: Decimal;
      lastAt: Date;
    } | null,
  ): StatisticsTradeRecord | null {
    if (!group) return null;
    return {
      tradeGroupId: group.tradeGroupId,
      symbol: group.symbol,
      realizedPnlUsd: usdString(group.realized),
      returnPct: group.costBasis.gt(0)
        ? group.realized.div(group.costBasis).mul(100).toFixed(2)
        : null,
      occurredAt: group.lastAt.toISOString(),
    };
  }

  private buildComparison(
    current: {
      realizedPnlUsd: string;
      netPnlUsd: string;
      tradesCount: number;
      winRatePct: string | null;
      profitFactor: string | null;
    },
    previous: {
      realizedPnlUsd: string;
      netPnlUsd: string;
      tradesCount: number;
      winRatePct: string | null;
      profitFactor: string | null;
    },
    currentVolume: Decimal,
    previousVolume: Decimal,
    periodFrom: string,
    periodTo: string,
  ): StatisticsComparison {
    const winRateDelta =
      current.winRatePct !== null && previous.winRatePct !== null
        ? decimal(current.winRatePct).minus(previous.winRatePct).toFixed(2)
        : null;
    const profitFactorDelta =
      current.profitFactor !== null && previous.profitFactor !== null
        ? decimal(current.profitFactor).minus(previous.profitFactor).toFixed(4)
        : null;
    return {
      periodFrom,
      periodTo,
      realizedPnlDeltaUsd: usdString(
        decimal(current.realizedPnlUsd).minus(previous.realizedPnlUsd),
      ),
      netPnlDeltaUsd: usdString(decimal(current.netPnlUsd).minus(previous.netPnlUsd)),
      volumeDeltaUsd: usdString(currentVolume.minus(previousVolume)),
      tradesDelta: current.tradesCount - previous.tradesCount,
      winRateDeltaPp: winRateDelta,
      profitFactorDelta,
    };
  }

  private async earliestTransactionDate(userId: string, timezone: string): Promise<string | null> {
    const [row] = await this.db
      .select({ firstAt: sql<Date | null>`min(${transactions.occurredAt})` })
      .from(transactions)
      .where(eq(transactions.userId, userId));
    if (!row?.firstAt) return null;
    return isoDateInTimeZone(new Date(row.firstAt), timezone);
  }

  private async activeDays(
    userId: string,
    instants: { fromInstant: Date | null; toInstantExclusive: Date | null },
    timezone: string,
  ): Promise<number> {
    const conditions: SQL[] = [eq(transactions.userId, userId)];
    if (instants.fromInstant) conditions.push(gte(transactions.occurredAt, instants.fromInstant));
    if (instants.toInstantExclusive) {
      conditions.push(lt(transactions.occurredAt, instants.toInstantExclusive));
    }
    const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
    const [row] = await this.db
      .select({
        days: sql<number>`count(distinct to_char(${transactions.occurredAt} AT TIME ZONE ${timezoneLiteral}, 'YYYY-MM-DD'))::int`,
      })
      .from(transactions)
      .where(and(...conditions));
    return Number(row?.days ?? 0);
  }

  private keyExpression(
    column: SQLWrapper,
    granularity: 'hour' | 'day' | 'month',
    timezoneLiteral: SQL,
  ) {
    if (granularity === 'hour') {
      return sql<string>`to_char(date_trunc('hour', ${column} AT TIME ZONE ${timezoneLiteral}), 'YYYY-MM-DD HH24')`;
    }
    if (granularity === 'day') {
      return sql<string>`to_char(date_trunc('day', ${column} AT TIME ZONE ${timezoneLiteral}), 'YYYY-MM-DD')`;
    }
    return sql<string>`to_char(date_trunc('month', ${column} AT TIME ZONE ${timezoneLiteral}), 'YYYY-MM')`;
  }

  private async buildBuckets(
    userId: string,
    _preset: StatisticsPreset,
    plan: GranularityPlan,
    instants: { fromInstant: Date | null; toInstantExclusive: Date | null },
    timezone: string,
  ): Promise<{
    buckets: StatisticsBucket[];
    groupStats: Array<{
      tradeGroupId: string;
      symbol: string;
      realized: Decimal;
      proceeds: Decimal;
      costBasis: Decimal;
      lastAt: Date;
      lastKey: string;
      openedAt: Date | null;
    }>;
  }> {
    const accs: BucketAcc[] = plan.defs.map((def) => ({
      def,
      realized: new Decimal(0),
      fees: new Decimal(0),
      gas: new Decimal(0),
      deposits: new Decimal(0),
      withdrawals: new Decimal(0),
      income: new Decimal(0),
      adjustments: new Decimal(0),
      groupIds: new Set<string>(),
    }));
    if (accs.length === 0) return { buckets: [], groupStats: [] };

    const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
    const transactionConditions: SQL[] = [eq(transactions.userId, userId)];
    const consumptionConditions: SQL[] = [eq(lots.userId, userId)];
    if (instants.fromInstant) {
      transactionConditions.push(gte(transactions.occurredAt, instants.fromInstant));
      consumptionConditions.push(gte(transactions.occurredAt, instants.fromInstant));
    }
    if (instants.toInstantExclusive) {
      transactionConditions.push(lt(transactions.occurredAt, instants.toInstantExclusive));
      consumptionConditions.push(lt(transactions.occurredAt, instants.toInstantExclusive));
    }
    const keyTx = this.keyExpression(transactions.occurredAt, plan.granularity, timezoneLiteral);

    const groupRows = await this.db
      .select({
        key: keyTx,
        groupId: lots.tradeGroupId,
        symbol: assets.symbol,
        realized: sql<string>`coalesce(sum(${lotConsumptions.realizedPnlUsd}), 0)::text`,
        proceeds: sql<string>`coalesce(sum(${lotConsumptions.proceedsUsd}), 0)::text`,
        costBasis: sql<string>`coalesce(sum(${lotConsumptions.costBasisUsd}), 0)::text`,
        lastAt: sql<Date>`max(${transactions.occurredAt})`,
        openedAt: tradeGroups.openedAt,
      })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .innerJoin(transactions, eq(lotConsumptions.disposalTransactionId, transactions.id))
      .innerJoin(assets, eq(lots.assetId, assets.id))
      .leftJoin(tradeGroups, eq(lots.tradeGroupId, tradeGroups.id))
      .where(and(...consumptionConditions))
      .groupBy(keyTx, lots.tradeGroupId, lots.assetId, assets.symbol, tradeGroups.openedAt);

    const groupMap = new Map<
      string,
      {
        tradeGroupId: string;
        symbol: string;
        realized: Decimal;
        proceeds: Decimal;
        costBasis: Decimal;
        lastAt: Date;
        lastKey: string;
        openedAt: Date | null;
      }
    >();

    for (const row of groupRows) {
      const index = plan.indexFor(row.key);
      const value = decimal(row.realized);
      const proceeds = decimal(row.proceeds);
      const costBasis = decimal(row.costBasis);
      if (index >= 0 && accs[index]) {
        accs[index].realized = accs[index].realized.plus(value);
      }
      if (!row.groupId) continue;
      const lastAt = new Date(row.lastAt);
      const openedAt = row.openedAt ? new Date(row.openedAt) : null;
      const existing = groupMap.get(row.groupId);
      if (existing) {
        existing.realized = existing.realized.plus(value);
        existing.proceeds = existing.proceeds.plus(proceeds);
        existing.costBasis = existing.costBasis.plus(costBasis);
        if (lastAt.getTime() >= existing.lastAt.getTime()) {
          existing.lastAt = lastAt;
          existing.lastKey = row.key;
        }
      } else {
        groupMap.set(row.groupId, {
          tradeGroupId: row.groupId,
          symbol: row.symbol,
          realized: value,
          proceeds,
          costBasis,
          lastAt,
          lastKey: row.key,
          openedAt,
        });
      }
    }

    // Attribute each trade group to the bucket of its last disposal in the
    // period, so per-bucket trade counts add up to summary.tradesCount.
    for (const group of groupMap.values()) {
      const index = plan.indexFor(group.lastKey);
      if (index >= 0 && accs[index]) accs[index].groupIds.add(group.tradeGroupId);
    }

    const feeRows = await this.db
      .select({
        key: keyTx,
        fees: sql<string>`coalesce(sum(${transactions.feesUsd}), 0)::text`,
      })
      .from(transactions)
      .where(and(...transactionConditions))
      .groupBy(keyTx);
    for (const row of feeRows) {
      const index = plan.indexFor(row.key);
      if (index >= 0 && accs[index]) {
        accs[index].fees = accs[index].fees.plus(decimal(row.fees));
      }
    }

    const cashRows = await this.db
      .select({
        key: keyTx,
        type: transactions.type,
        total: sql<string>`coalesce(sum(${postings.usdValue}), 0)::text`,
      })
      .from(postings)
      .innerJoin(transactions, eq(postings.transactionId, transactions.id))
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          ...transactionConditions,
          eq(accounts.type, 'wallet'),
          inArray(transactions.type, ['deposit', 'withdrawal', 'income', 'adjustment']),
        ),
      )
      .groupBy(keyTx, transactions.type);
    for (const row of cashRows) {
      const index = plan.indexFor(row.key);
      if (index < 0 || !accs[index]) continue;
      const value = decimal(row.total);
      if (row.type === 'deposit') accs[index].deposits = accs[index].deposits.plus(value);
      else if (row.type === 'withdrawal')
        accs[index].withdrawals = accs[index].withdrawals.plus(value.abs());
      else if (row.type === 'income') accs[index].income = accs[index].income.plus(value);
      else if (row.type === 'adjustment')
        accs[index].adjustments = accs[index].adjustments.plus(value);
    }

    const gasConditions: SQL[] = [
      eq(swapOrders.userId, userId),
      eq(swapOrders.status, 'CONFIRMED'),
      isNotNull(swapOrders.confirmedAt),
    ];
    if (instants.fromInstant) gasConditions.push(gte(swapOrders.confirmedAt, instants.fromInstant));
    if (instants.toInstantExclusive) {
      gasConditions.push(lt(swapOrders.confirmedAt, instants.toInstantExclusive));
    }
    const gasKey = this.keyExpression(swapOrders.confirmedAt, plan.granularity, timezoneLiteral);
    const gasRows = await this.db
      .select({
        key: gasKey,
        gas: sql<string>`coalesce(sum(${swapOrders.networkFeeUsd}), 0)::text`,
      })
      .from(swapOrders)
      .where(and(...gasConditions))
      .groupBy(gasKey);
    for (const row of gasRows) {
      const index = plan.indexFor(row.key);
      if (index >= 0 && accs[index]) {
        accs[index].gas = accs[index].gas.plus(decimal(row.gas));
      }
    }

    const buckets: StatisticsBucket[] = accs.map((acc) => ({
      key: acc.def.key,
      label: acc.def.label,
      realizedPnlUsd: usdString(acc.realized),
      feesUsd: usdString(acc.fees),
      gasUsd: usdString(acc.gas),
      depositsUsd: usdString(acc.deposits),
      withdrawalsUsd: usdString(acc.withdrawals),
      netPnlUsd: usdString(acc.realized.plus(acc.income).plus(acc.adjustments).minus(acc.fees)),
      tradesCount: acc.groupIds.size,
    }));

    return { buckets, groupStats: [...groupMap.values()] };
  }

  private equityLabel(point: RawEquityPoint, preset: StatisticsPreset): string {
    const timeZone = point.displayTimezone;
    if (preset === 'day') {
      if (point.source === 'snapshot') {
        return new Intl.DateTimeFormat('ru-RU', {
          day: 'numeric',
          month: 'short',
          timeZone,
        })
          .format(point.at)
          .replace('.', '');
      }
      return new Intl.DateTimeFormat('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone,
      }).format(point.at);
    }
    if (preset === 'week' || preset === 'month') {
      return new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'short',
        timeZone,
      })
        .format(point.at)
        .replace('.', '');
    }
    if (preset === 'year' || preset === 'all') {
      return new Intl.DateTimeFormat('ru-RU', {
        month: 'short',
        year: '2-digit',
        timeZone,
      })
        .format(point.at)
        .replace('.', '');
    }
    return new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone })
      .format(point.at)
      .replace('.', '');
  }

  private async buildEquity(
    userId: string,
    preset: StatisticsPreset,
    from: string | null,
    to: string | null,
    instants: { fromInstant: Date | null; toInstantExclusive: Date | null },
    timezone: string,
    now: Date,
  ): Promise<{
    points: StatisticsEquityPoint[];
    maxDrawdownPct: string | null;
    capitalStartUsd: string | null;
    capitalEndUsd: string | null;
  }> {
    let rawPoints: RawEquityPoint[] = [];

    if (preset === 'day' && instants.fromInstant && instants.toInstantExclusive) {
      const rows = await this.db
        .select()
        .from(portfolioEquityPoints)
        .where(
          and(
            eq(portfolioEquityPoints.userId, userId),
            gte(portfolioEquityPoints.bucketAt, instants.fromInstant),
            lt(portfolioEquityPoints.bucketAt, instants.toInstantExclusive),
          ),
        )
        .orderBy(asc(portfolioEquityPoints.bucketAt));
      rawPoints = rows.map((row) => ({
        at: row.bucketAt,
        date: isoDateInTimeZone(row.bucketAt, timezone),
        displayTimezone: timezone,
        source: 'hourly' as const,
        cashUsd: row.cashUsd,
        positionsValueUsd: row.positionsValueUsd,
        equityUsd: row.equityUsd,
      }));
    }

    if (rawPoints.length === 0) {
      const conditions: SQL[] = [eq(portfolioSnapshots.userId, userId)];
      if (from) conditions.push(gte(portfolioSnapshots.snapshotDate, from));
      if (to) conditions.push(lte(portfolioSnapshots.snapshotDate, to));
      const rows = await this.db
        .select()
        .from(portfolioSnapshots)
        .where(and(...conditions))
        .orderBy(asc(portfolioSnapshots.snapshotDate));
      rawPoints = rows.map((row) => ({
        // snapshot_date is an owner-local calendar date, not a UTC instant.
        at: new Date(`${row.snapshotDate}T12:00:00.000Z`),
        date: row.snapshotDate,
        displayTimezone: 'UTC',
        source: 'snapshot' as const,
        cashUsd: row.cashUsd,
        positionsValueUsd: row.positionsValueUsd,
        equityUsd: row.equityUsd,
      }));
    }

    if (rawPoints.length === 0) {
      const curve = await this.reporting.equityCurve(userId);
      const snapshotCurve = curve.valuation === 'daily-snapshots';
      rawPoints = curve.points
        .map((point) => {
          if (snapshotCurve) {
            const date = point.date.slice(0, 10);
            return {
              at: new Date(`${date}T12:00:00.000Z`),
              date,
              displayTimezone: 'UTC',
              source: 'snapshot' as const,
              cashUsd: point.cashUsd,
              positionsValueUsd: point.positionsValueUsd,
              equityUsd: point.equityUsd,
            };
          }
          const at = new Date(point.date);
          return {
            at,
            date: isoDateInTimeZone(at, timezone),
            displayTimezone: timezone,
            source: 'curve' as const,
            cashUsd: point.cashUsd,
            positionsValueUsd: point.positionsValueUsd,
            equityUsd: point.equityUsd,
          };
        })
        .filter((point) => {
          if (from && point.date < from) return false;
          if (to && point.date > to) return false;
          return true;
        });
    }

    rawPoints.sort(
      (left, right) =>
        left.date.localeCompare(right.date) || left.at.getTime() - right.at.getTime(),
    );

    const monthly = preset === 'ytd' || preset === 'year' || preset === 'all';
    if (monthly) {
      const byMonth = new Map<string, RawEquityPoint>();
      for (const point of rawPoints) {
        const month = point.date.slice(0, 7);
        const existing = byMonth.get(month);
        if (!existing || point.date >= existing.date) byMonth.set(month, point);
      }
      rawPoints = [...byMonth.values()].sort((left, right) => left.date.localeCompare(right.date));
    }

    const today = isoDateInTimeZone(now, timezone);
    const last = rawPoints[rawPoints.length - 1];
    if (!last || last.date !== today) {
      const positions = await this.reporting.positions(userId);
      const live: RawEquityPoint = {
        at: now,
        date: today,
        displayTimezone: timezone,
        source: 'curve',
        cashUsd: positions.cashUsd,
        positionsValueUsd: positions.positionsValueUsd,
        equityUsd: positions.equityUsd,
      };
      if (monthly && last && last.date.slice(0, 7) === today.slice(0, 7)) {
        // Keep one point per month: replace the current month's latest snapshot with live equity.
        rawPoints[rawPoints.length - 1] = live;
      } else {
        rawPoints.push(live);
      }
    }

    const points: StatisticsEquityPoint[] = rawPoints.map((point) => ({
      at: point.at.toISOString(),
      label: this.equityLabel(point, preset),
      equityUsd: usdString(decimal(point.equityUsd)),
      cashUsd: usdString(decimal(point.cashUsd)),
      positionsValueUsd: usdString(decimal(point.positionsValueUsd)),
    }));

    let peak = new Decimal(0);
    let hasPeak = false;
    let maxDrawdown = new Decimal(0);
    for (const point of rawPoints) {
      const value = decimal(point.equityUsd);
      if (!hasPeak || value.gt(peak)) {
        peak = value;
        hasPeak = true;
      }
      if (peak.gt(0)) {
        const drawdown = value.minus(peak).div(peak).mul(100);
        if (drawdown.lt(maxDrawdown)) maxDrawdown = drawdown;
      }
    }

    return {
      points,
      maxDrawdownPct: hasPeak ? maxDrawdown.toFixed(2) : null,
      capitalStartUsd: points[0]?.equityUsd ?? null,
      capitalEndUsd: points[points.length - 1]?.equityUsd ?? null,
    };
  }
}
