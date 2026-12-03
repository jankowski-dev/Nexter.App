import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import {
  assets,
  chains,
  sandboxCandles,
  sandboxTokens,
  watchlist,
  watchlistGroups,
  type Database,
} from '@nexter/db';
import { SANDBOX_TIMEFRAME, SANDBOX_TIMEFRAME_MS } from '@nexter/contracts';
import { DB } from '../../shared/db/db.module';

export interface SandboxCandleUpsertOptions {
  /**
   * Synthetic (CoinGecko) data may only replace rows that are already
   * synthetic; a real GeckoTerminal/Binance bar always wins.
   */
  protectPrimaryRows?: boolean;
}

export interface SandboxTokenRecord {
  id: string;
  userId: string;
  tokenKey: string;
  symbol: string;
  name: string;
  chain: string;
  contractAddress: string | null;
  coingeckoId: string | null;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DefaultWatchlistAsset {
  assetId: string;
  symbol: string;
  name: string;
  chain: string;
  contractAddress: string | null;
  coingeckoId: string | null;
  isCashEquivalent: boolean;
}

export interface SandboxTokenInsert {
  userId: string;
  tokenKey: string;
  symbol: string;
  name: string;
  chain: string;
  contractAddress: string | null;
  coingeckoId: string | null;
  enabled: boolean;
}

export interface SandboxTokenUpdate {
  symbol?: string;
  name?: string;
  coingeckoId?: string | null;
  enabled?: boolean;
}

export interface SandboxCandleInput {
  tokenKey: string;
  timeframe: typeof SANDBOX_TIMEFRAME;
  openTime: Date;
  open: string;
  high: string;
  low: string;
  close: string;
  volumeUsd: string;
  source: string;
  fetchedAt: Date;
}

export interface SandboxCandleStats {
  available: number;
  firstOpenTime: Date | null;
  lastOpenTime: Date | null;
  syntheticCandles: number;
}

/** Drizzle access for the sandbox token universe and its 1h candle store. */
@Injectable()
export class SandboxRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Active assets in the owner's default `Избранное` group. This is the only
   * source for new sandbox tokens; the chain/contract come from the asset, not
   * from free-form client input.
   */
  async listDefaultWatchlistAssets(userId: string): Promise<DefaultWatchlistAsset[]> {
    return this.db
      .select({
        assetId: assets.id,
        symbol: assets.symbol,
        name: assets.name,
        chain: chains.code,
        contractAddress: assets.contractAddress,
        coingeckoId: assets.coingeckoId,
        isCashEquivalent: assets.isCashEquivalent,
      })
      .from(watchlist)
      .innerJoin(
        watchlistGroups,
        and(
          eq(watchlist.groupId, watchlistGroups.id),
          eq(watchlistGroups.userId, userId),
          eq(watchlistGroups.isDefault, true),
        ),
      )
      .innerJoin(assets, eq(watchlist.assetId, assets.id))
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(and(eq(watchlist.userId, userId), isNull(watchlist.archivedAt)))
      .orderBy(asc(assets.symbol), asc(assets.id));
  }

  async listTokens(userId: string): Promise<SandboxTokenRecord[]> {
    return this.db
      .select()
      .from(sandboxTokens)
      .where(eq(sandboxTokens.userId, userId))
      .orderBy(asc(sandboxTokens.symbol), asc(sandboxTokens.tokenKey));
  }

  async findTokenById(userId: string, id: string): Promise<SandboxTokenRecord | null> {
    const [row] = await this.db
      .select()
      .from(sandboxTokens)
      .where(and(eq(sandboxTokens.userId, userId), eq(sandboxTokens.id, id)))
      .limit(1);

    return row ?? null;
  }

  async insertToken(input: SandboxTokenInsert): Promise<SandboxTokenRecord> {
    const [row] = await this.db.insert(sandboxTokens).values(input).returning();
    if (!row) throw new Error('Sandbox token insert returned no row');

    return row;
  }

  async updateToken(
    userId: string,
    id: string,
    patch: SandboxTokenUpdate,
  ): Promise<SandboxTokenRecord | null> {
    const set: SandboxTokenUpdate & { updatedAt: Date } = { updatedAt: new Date() };
    if (patch.symbol !== undefined) set.symbol = patch.symbol;
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.coingeckoId !== undefined) set.coingeckoId = patch.coingeckoId;
    if (patch.enabled !== undefined) set.enabled = patch.enabled;

    const [row] = await this.db
      .update(sandboxTokens)
      .set(set)
      .where(and(eq(sandboxTokens.userId, userId), eq(sandboxTokens.id, id)))
      .returning();

    return row ?? null;
  }

  /**
   * Upserts candles by `(tokenKey, timeframe, openTime)`. Candles are shared by
   * provider key because the integration is read-only market data; every query
   * that exposes them is scoped through the owner's token universe.
   *
   * With `protectPrimaryRows`, a synthetic (CoinGecko) row only replaces an
   * existing synthetic row, so a temporary primary-provider failure cannot
   * downgrade real OHLCV.
   */
  async upsertCandles(
    rows: SandboxCandleInput[],
    options: SandboxCandleUpsertOptions = {},
  ): Promise<number> {
    if (rows.length === 0) return 0;

    await this.db
      .insert(sandboxCandles)
      .values(rows)
      .onConflictDoUpdate({
        target: [sandboxCandles.tokenKey, sandboxCandles.timeframe, sandboxCandles.openTime],
        set: {
          open: sql`excluded."open"`,
          high: sql`excluded."high"`,
          low: sql`excluded."low"`,
          close: sql`excluded."close"`,
          volumeUsd: sql`excluded."volume_usd"`,
          source: sql`excluded."source"`,
          fetchedAt: sql`excluded."fetched_at"`,
        },
        setWhere: options.protectPrimaryRows
          ? sql`${sandboxCandles.source} = 'coingecko'`
          : undefined,
      });

    return rows.length;
  }

  async candleStatsMany(tokenKeys: string[]): Promise<Map<string, SandboxCandleStats>> {
    const unique = [...new Set(tokenKeys)];
    if (unique.length === 0) return new Map();

    const rows = await this.db
      .select({
        tokenKey: sandboxCandles.tokenKey,
        available: sql<number>`count(*)::int`,
        firstOpenTime: sql<Date | null>`min(${sandboxCandles.openTime})`,
        lastOpenTime: sql<Date | null>`max(${sandboxCandles.openTime})`,
        syntheticCandles: sql<number>`(count(*) filter (where ${sandboxCandles.source} = 'coingecko'))::int`,
      })
      .from(sandboxCandles)
      .where(
        and(
          eq(sandboxCandles.timeframe, SANDBOX_TIMEFRAME),
          inArray(sandboxCandles.tokenKey, unique),
        ),
      )
      .groupBy(sandboxCandles.tokenKey);

    return new Map(
      rows.map((row) => [
        row.tokenKey,
        {
          available: Number(row.available ?? 0),
          firstOpenTime: row.firstOpenTime ? new Date(row.firstOpenTime) : null,
          lastOpenTime: row.lastOpenTime ? new Date(row.lastOpenTime) : null,
          syntheticCandles: Number(row.syntheticCandles ?? 0),
        },
      ]),
    );
  }

  /**
   * Candle summary for an explicit half-open window `[from, to)`.
   *
   * Used by the historical replay preflight: coverage is window-specific, so a
   * fully covered evaluation window is `ok` even when older history is missing.
   * Candles are shared by provider key; callers scope the keys through the
   * owner's token universe first.
   */
  async candleStatsBetween(
    tokenKeys: readonly string[],
    from: Date,
    to: Date,
  ): Promise<Map<string, SandboxCandleStats>> {
    const unique = [...new Set(tokenKeys)];
    if (unique.length === 0 || from.getTime() >= to.getTime()) return new Map();

    const rows = await this.db
      .select({
        tokenKey: sandboxCandles.tokenKey,
        available: sql<number>`count(*)::int`,
        firstOpenTime: sql<Date | null>`min(${sandboxCandles.openTime})`,
        lastOpenTime: sql<Date | null>`max(${sandboxCandles.openTime})`,
        syntheticCandles: sql<number>`(count(*) filter (where ${sandboxCandles.source} = 'coingecko'))::int`,
      })
      .from(sandboxCandles)
      .where(
        and(
          eq(sandboxCandles.timeframe, SANDBOX_TIMEFRAME),
          inArray(sandboxCandles.tokenKey, unique),
          gte(sandboxCandles.openTime, from),
          lt(sandboxCandles.openTime, to),
        ),
      )
      .groupBy(sandboxCandles.tokenKey);

    return new Map(
      rows.map((row) => [
        row.tokenKey,
        {
          available: Number(row.available ?? 0),
          firstOpenTime: row.firstOpenTime ? new Date(row.firstOpenTime) : null,
          lastOpenTime: row.lastOpenTime ? new Date(row.lastOpenTime) : null,
          syntheticCandles: Number(row.syntheticCandles ?? 0),
        },
      ]),
    );
  }

  /**
   * Latest candle **open** per token whose close is not in the future.
   *
   * A replay ends at the earliest of these across the selected tokens, so every
   * token has data at the end; the stored `to_time` is that open plus one bar.
   */
  async latestClosedOpenTimes(
    tokenKeys: readonly string[],
    now: Date = new Date(),
  ): Promise<Map<string, Date>> {
    const unique = [...new Set(tokenKeys)];
    if (unique.length === 0) return new Map();

    const cutoff = new Date(now.getTime() - SANDBOX_TIMEFRAME_MS);
    const rows = await this.db
      .select({
        tokenKey: sandboxCandles.tokenKey,
        latestOpenTime: sql<Date | null>`max(${sandboxCandles.openTime})`,
      })
      .from(sandboxCandles)
      .where(
        and(
          eq(sandboxCandles.timeframe, SANDBOX_TIMEFRAME),
          inArray(sandboxCandles.tokenKey, unique),
          lte(sandboxCandles.openTime, cutoff),
        ),
      )
      .groupBy(sandboxCandles.tokenKey);

    return new Map(
      rows
        .filter(
          (row): row is { tokenKey: string; latestOpenTime: Date } => row.latestOpenTime !== null,
        )
        .map((row) => [row.tokenKey, new Date(row.latestOpenTime)]),
    );
  }
}
