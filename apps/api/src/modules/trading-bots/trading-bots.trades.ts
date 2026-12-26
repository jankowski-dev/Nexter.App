import { desc, eq, sql } from 'drizzle-orm';
import { assets, botTrades, chains, type Database } from '@nexter/db';
import type { BotTradeSummariesResponse, BotTradesResponse } from '@nexter/contracts';
import { assetContract, requireBot, toTrade } from './trading-bots.shared';

export async function trades(
  db: Database,
  userId: string,
  id: string,
  limit: number,
  offset = 0,
): Promise<BotTradesResponse> {
  await requireBot(db, userId, id);
  const rows = await db
    .select({ trade: botTrades, asset: assets, chainCode: chains.code })
    .from(botTrades)
    .innerJoin(assets, eq(botTrades.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(eq(botTrades.botId, id))
    .orderBy(desc(botTrades.executedAt))
    .limit(limit)
    .offset(offset);

  return {
    data: rows.map((row) => toTrade(row.trade, assetContract(row.asset, row.chainCode))),
  };
}

export async function tradeSummaries(
  db: Database,
  userId: string,
  id: string,
): Promise<BotTradeSummariesResponse> {
  await requireBot(db, userId, id);
  const rows = await db
    .select({
      asset: assets,
      chainCode: chains.code,
      realizedPnl: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
      grossProfit: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0 then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
      grossLoss: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0 then -1 * ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
      tradesCount: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell'))::int`,
      wins: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0))::int`,
      losses: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0))::int`,
    })
    .from(botTrades)
    .innerJoin(assets, eq(botTrades.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(eq(botTrades.botId, id))
    .groupBy(assets.id, chains.code)
    .orderBy(desc(sql`count(*)`));

  return {
    data: rows.map((row) => ({
      asset: assetContract(row.asset, row.chainCode),
      realizedPnlUsd: row.realizedPnl,
      grossProfitUsd: row.grossProfit,
      grossLossUsd: row.grossLoss,
      tradesCount: Number(row.tradesCount),
      wins: Number(row.wins),
      losses: Number(row.losses),
    })),
  };
}
