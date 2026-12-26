import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { botTrades, settings, tradingBots, type Database, type TradingBotRecord } from '@nexter/db';
import type { BotAggregateStats, BotStatsPeriod, BotSummary } from '@nexter/contracts';
import { strategyByKey } from '@nexter/strategies';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import type { MarketQuoteService } from '../market-data/market-quote.service';
import { loadPositions } from './trading-bots.shared';

export async function resolveStatsWindow(
  db: Database,
  userId: string,
  period: BotStatsPeriod,
  resolveTimeZone: (value: string | null | undefined) => string,
): Promise<{ from: Date; to: Date }> {
  const [settingsRow] = await db
    .select({ timezone: settings.timezone })
    .from(settings)
    .where(eq(settings.userId, userId))
    .limit(1);
  const timezone = resolveTimeZone(settingsRow?.timezone);
  const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
  const start =
    period === '24h'
      ? sql`now() - interval '24 hours'`
      : period === 'today'
        ? sql`date_trunc('day', now() at time zone ${timezoneLiteral}) at time zone ${timezoneLiteral}`
        : period === '7d'
          ? sql`(date_trunc('day', now() at time zone ${timezoneLiteral}) - interval '6 days') at time zone ${timezoneLiteral}`
          : sql`date_trunc('month', now() at time zone ${timezoneLiteral}) at time zone ${timezoneLiteral}`;
  const boundaries = await db.execute(sql`select ${start} as from_ts, now() as to_ts`);
  const boundary = boundaries.rows[0] as
    { from_ts: Date | string; to_ts: Date | string } | undefined;
  if (!boundary) throw new Error('Failed to resolve robot stats period');

  return { from: new Date(boundary.from_ts), to: new Date(boundary.to_ts) };
}

export async function aggregateStats(
  db: Database,
  userId: string,
  period: BotStatsPeriod,
  resolveTimeZone: (value: string | null | undefined) => string,
): Promise<BotAggregateStats> {
  const window = await resolveStatsWindow(db, userId, period, resolveTimeZone);
  const tradeWhere = and(
    eq(tradingBots.userId, userId),
    isNull(tradingBots.archivedAt),
    eq(botTrades.side, 'sell'),
    gte(botTrades.executedAt, window.from),
    lt(botTrades.executedAt, window.to),
  );

  const [totalsRows, budgetRows] = await Promise.all([
    db
      .select({
        grossProfit: sql<string>`coalesce(sum(case when ${botTrades.realizedPnlUsd} > 0 then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
        grossLoss: sql<string>`coalesce(sum(case when ${botTrades.realizedPnlUsd} < 0 then -1 * ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
        closedTrades: sql<number>`count(*)::int`,
        activeBots: sql<number>`count(distinct ${botTrades.botId})::int`,
      })
      .from(botTrades)
      .innerJoin(tradingBots, eq(botTrades.botId, tradingBots.id))
      .where(tradeWhere),
    db
      .select({
        budget: sql<string>`coalesce(sum(${tradingBots.budgetUsd}), 0)::text`,
        botsCount: sql<number>`count(*)::int`,
      })
      .from(tradingBots)
      .where(and(eq(tradingBots.userId, userId), isNull(tradingBots.archivedAt))),
  ]);

  const totals = totalsRows[0];
  const budgetRow = budgetRows[0];
  if (!totals || !budgetRow) throw new Error('Failed to aggregate robot stats');

  const grossProfit = decimal(totals.grossProfit);
  const grossLoss = decimal(totals.grossLoss);
  const pl = grossProfit.minus(grossLoss);
  const budget = decimal(budgetRow.budget);

  return {
    period,
    from: window.from.toISOString(),
    to: window.to.toISOString(),
    plUsd: usdString(pl),
    grossProfitUsd: usdString(grossProfit),
    grossLossUsd: usdString(grossLoss),
    profitFactor: grossLoss.gt(0) ? grossProfit.div(grossLoss).toFixed(2) : null,
    budgetUsd: usdString(budget),
    plPct: budget.gt(0) ? pl.div(budget).mul(100).toFixed(2) : null,
    botsCount: Number(budgetRow.botsCount),
    activeBotsCount: Number(totals.activeBots),
    closedTradesCount: Number(totals.closedTrades),
  };
}

export async function toSummary(
  db: Database,
  quotes: MarketQuoteService,
  bot: TradingBotRecord,
  window?: { from: Date; to: Date },
): Promise<BotSummary> {
  const [positions, tradeStats, periodTradeStats] = await Promise.all([
    loadPositions(db, quotes, bot.id),
    loadTradeStats(db, bot.id),
    window ? loadTradeStats(db, bot.id, window) : Promise.resolve(null),
  ]);

  const positionsValue = positions.reduce(
    (total, position) => total.plus(decimal(position.valueUsd ?? position.costBasisUsd)),
    new Decimal(0),
  );
  const unrealized = positions.reduce(
    (total, position) => total.plus(decimal(position.unrealizedPnlUsd ?? '0')),
    new Decimal(0),
  );
  const realized = tradeStats.realizedPnl;
  const wins = tradeStats.wins;
  const losses = tradeStats.losses;
  const grossProfit = tradeStats.grossProfit;
  const grossLoss = tradeStats.grossLoss;
  const equity = decimal(bot.cashUsd).plus(positionsValue);

  return {
    id: bot.id,
    name: bot.name,
    description: bot.description,
    icon: bot.icon,
    status: bot.status as BotSummary['status'],
    strategy: {
      key: bot.strategyKey as BotSummary['strategy']['key'],
      name: strategyByKey.get(bot.strategyKey)?.name ?? bot.strategyKey,
      icon: strategyByKey.get(bot.strategyKey)?.icon ?? 'beaker',
      kind: strategyByKey.get(bot.strategyKey)?.kind ?? 'system',
    },
    budgetUsd: bot.budgetUsd,
    cashUsd: bot.cashUsd,
    maxPositions: bot.maxPositions,
    positionSizePct: Number(bot.positionSizePct),
    feeBps: bot.feeBps,
    slippageBps: bot.slippageBps,
    maxDailyLossPct: Number(bot.maxDailyLossPct),
    cooldownMinutes: bot.cooldownMinutes,
    origin: bot.origin === 'ai' ? 'ai' : 'manual',
    aiCandidateId: bot.aiCandidateId ?? null,
    evaluationTimeframe: bot.evaluationTimeframe ?? null,
    startedAt: bot.startedAt?.toISOString() ?? null,
    stoppedAt: bot.stoppedAt?.toISOString() ?? null,
    lastTickAt: bot.lastTickAt?.toISOString() ?? null,
    archivedAt: bot.archivedAt?.toISOString() ?? null,
    createdAt: bot.createdAt.toISOString(),
    updatedAt: bot.updatedAt.toISOString(),
    stats: {
      budgetUsd: bot.budgetUsd,
      cashUsd: bot.cashUsd,
      positionsValueUsd: usdString(positionsValue),
      equityUsd: usdString(equity),
      realizedPnlUsd: usdString(realized),
      unrealizedPnlUsd: usdString(unrealized),
      totalPnlUsd: usdString(equity.minus(decimal(bot.budgetUsd))),
      grossProfitUsd: usdString(grossProfit),
      grossLossUsd: usdString(grossLoss),
      profitFactor: grossLoss.gt(0) ? grossProfit.div(grossLoss).toFixed(2) : null,
      winRate: wins + losses > 0 ? ((wins / (wins + losses)) * 100).toFixed(2) : null,
      tradesCount: tradeStats.tradesCount,
      buysCount: tradeStats.buysCount,
      wins,
      losses,
      openPositions: positions.length,
      maxDrawdownPct: decimal(bot.maxDrawdownPct).toFixed(2),
    },
    periodStats:
      window && periodTradeStats
        ? {
            from: window.from.toISOString(),
            to: window.to.toISOString(),
            realizedPnlUsd: usdString(periodTradeStats.realizedPnl),
            grossProfitUsd: usdString(periodTradeStats.grossProfit),
            grossLossUsd: usdString(periodTradeStats.grossLoss),
            profitFactor: periodTradeStats.grossLoss.gt(0)
              ? periodTradeStats.grossProfit.div(periodTradeStats.grossLoss).toFixed(2)
              : null,
            winRate:
              periodTradeStats.wins + periodTradeStats.losses > 0
                ? (
                    (periodTradeStats.wins / (periodTradeStats.wins + periodTradeStats.losses)) *
                    100
                  ).toFixed(2)
                : null,
            realizedPct: decimal(bot.budgetUsd).gt(0)
              ? periodTradeStats.realizedPnl.div(bot.budgetUsd).mul(100).toFixed(2)
              : null,
            closedTradesCount: periodTradeStats.tradesCount,
            buysCount: periodTradeStats.buysCount,
            wins: periodTradeStats.wins,
            losses: periodTradeStats.losses,
          }
        : null,
  };
}

export async function loadTradeStats(
  db: Database,
  botId: string,
  window?: { from: Date; to: Date },
): Promise<{
  tradesCount: number;
  buysCount: number;
  realizedPnl: Decimal;
  wins: number;
  losses: number;
  grossProfit: Decimal;
  grossLoss: Decimal;
}> {
  const where = window
    ? and(
        eq(botTrades.botId, botId),
        gte(botTrades.executedAt, window.from),
        lt(botTrades.executedAt, window.to),
      )
    : eq(botTrades.botId, botId);
  const [row] = await db
    .select({
      tradesCount: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell'))::int`,
      buysCount: sql<number>`(count(*) filter (where ${botTrades.side} = 'buy'))::int`,
      realizedPnl: sql<string>`coalesce(sum(${botTrades.realizedPnlUsd}) filter (where ${botTrades.side} = 'sell'), 0)::text`,
      wins: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0))::int`,
      losses: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0))::int`,
      grossProfit: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0 then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
      grossLoss: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0 then -1 * ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
    })
    .from(botTrades)
    .where(where);

  return {
    tradesCount: Number(row?.tradesCount ?? 0),
    buysCount: Number(row?.buysCount ?? 0),
    realizedPnl: decimal(row?.realizedPnl ?? '0'),
    wins: Number(row?.wins ?? 0),
    losses: Number(row?.losses ?? 0),
    grossProfit: decimal(row?.grossProfit ?? '0'),
    grossLoss: decimal(row?.grossLoss ?? '0'),
  };
}
