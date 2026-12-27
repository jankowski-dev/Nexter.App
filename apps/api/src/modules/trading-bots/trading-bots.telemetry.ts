import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { botEquitySnapshots, botEvents, botSignals, type Database } from '@nexter/db';
import type {
  BotEquityResponse,
  BotEventsResponse,
  BotSignal,
  BotSignalsResponse,
} from '@nexter/contracts';
import { loadTokens, requireBot, toEquityPoint, toEvent } from './trading-bots.shared';

export async function events(
  db: Database,
  userId: string,
  id: string,
  limit: number,
  offset = 0,
): Promise<BotEventsResponse> {
  await requireBot(db, userId, id);
  const rows = await db
    .select()
    .from(botEvents)
    .where(eq(botEvents.botId, id))
    .orderBy(desc(botEvents.createdAt))
    .limit(limit)
    .offset(offset);
  return { data: rows.map(toEvent) };
}

export async function equity(
  db: Database,
  userId: string,
  id: string,
  limit: number,
  offset = 0,
  days?: number,
): Promise<BotEquityResponse> {
  await requireBot(db, userId, id);
  const since = days ? new Date(Date.now() - days * 86_400_000) : null;

  if (days && days > 2) {
    const bucket =
      days <= 45
        ? sql`date_trunc('hour', ${botEquitySnapshots.capturedAt})`
        : sql`date_trunc('day', ${botEquitySnapshots.capturedAt})`;
    const rows = await db
      .select({
        capturedAt: sql<string>`max(${botEquitySnapshots.capturedAt})::text`,
        cashUsd: sql<string>`(array_agg(${botEquitySnapshots.cashUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
        positionsValueUsd: sql<string>`(array_agg(${botEquitySnapshots.positionsValueUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
        equityUsd: sql<string>`(array_agg(${botEquitySnapshots.equityUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
        realizedPnlUsd: sql<string>`(array_agg(${botEquitySnapshots.realizedPnlUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
        unrealizedPnlUsd: sql<string>`(array_agg(${botEquitySnapshots.unrealizedPnlUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
      })
      .from(botEquitySnapshots)
      .where(
        and(
          eq(botEquitySnapshots.botId, id),
          since ? gte(botEquitySnapshots.capturedAt, since) : undefined,
        ),
      )
      .groupBy(bucket)
      .orderBy(bucket);

    return {
      data: rows.map((row) => ({
        capturedAt: new Date(row.capturedAt).toISOString(),
        cashUsd: row.cashUsd,
        positionsValueUsd: row.positionsValueUsd,
        equityUsd: row.equityUsd,
        realizedPnlUsd: row.realizedPnlUsd,
        unrealizedPnlUsd: row.unrealizedPnlUsd,
      })),
    };
  }

  const rows = await db
    .select()
    .from(botEquitySnapshots)
    .where(
      and(
        eq(botEquitySnapshots.botId, id),
        since ? gte(botEquitySnapshots.capturedAt, since) : undefined,
      ),
    )
    .orderBy(desc(botEquitySnapshots.capturedAt))
    .limit(limit)
    .offset(offset);
  return { data: rows.reverse().map(toEquityPoint) };
}

export async function signals(
  db: Database,
  userId: string,
  id: string,
): Promise<BotSignalsResponse> {
  await requireBot(db, userId, id);
  const [tokens, rows] = await Promise.all([
    loadTokens(db, id),
    db.select().from(botSignals).where(eq(botSignals.botId, id)),
  ]);
  const byAsset = new Map(rows.map((row) => [row.assetId, row]));

  return {
    data: tokens.map((token) => {
      const signal = byAsset.get(token.assetId);
      return {
        assetId: token.assetId,
        symbol: token.symbol,
        name: token.name,
        chainCode: token.chainCode,
        logoUrl: token.logoUrl,
        priceUsd: signal?.priceUsd ?? null,
        change24hPct: signal?.change24hPct ?? null,
        action: (signal?.action ?? 'hold') as BotSignal['action'],
        reason: signal?.reason ?? 'Ожидает первого тика',
        hasPosition: signal?.hasPosition ?? false,
        updatedAt: signal?.updatedAt.toISOString() ?? null,
      };
    }),
  };
}
