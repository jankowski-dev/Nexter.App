import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { botTrades, settings, type Database, type TradingBotRecord } from '@nexter/db';
import type { BotSummary } from '@nexter/contracts';
import { strategyByKey } from '@nexter/strategies';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import { resolveTimezone } from '../accounting/report-period';
import type { MarketQuoteService } from '../market-data/market-quote.service';
import { loadPositions } from './trading-bots.shared';

export async function resolveTodayWindow(
  db: Database,
  userId: string,
): Promise<{ from: Date; to: Date }> {
  const [settingsRow] = await db
    .select({ timezone: settings.timezone })
    .from(settings)
    .where(eq(settings.userId, userId))
    .limit(1);
  const timezone = resolveTimezone(settingsRow?.timezone);
  const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
  const start = sql`date_trunc('day', now() at time zone ${timezoneLiteral}) at time zone ${timezoneLiteral}`;
  const boundaries = await db.execute(sql`select ${start} as from_ts, now() as to_ts`);
  const boundary = boundaries.rows[0] as
    { from_ts: Date | string; to_ts: Date | string } | undefined;
  if (!boundary) throw new Error('Failed to resolve robot today window');

  return { from: new Date(boundary.from_ts), to: new Date(boundary.to_ts) };
}

export async function toSummary(
  db: Database,
  quotes: MarketQuoteService,
  bot: TradingBotRecord,
  window: { from: Date; to: Date },
): Promise<BotSummary> {
  const [positions, tradeStats, todayTradeStats] = await Promise.all([
    loadPositions(db, quotes, bot.id),
    loadTradeStats(db, bot.id),
    loadTradeStats(db, bot.id, window),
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
    todayStats: {
      plUsd: usdString(todayTradeStats.realizedPnl),
      grossProfitUsd: usdString(todayTradeStats.grossProfit),
      grossLossUsd: usdString(todayTradeStats.grossLoss),
    },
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
