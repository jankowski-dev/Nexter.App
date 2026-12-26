import {
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { assets, imports } from './accounting';
import { users } from './auth';

export const prices = pgTable(
  'prices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    priceUsd: numeric('price_usd', { precision: 24, scale: 8 }).notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    source: text('source').notNull().default('manual'),
    importId: uuid('import_id').references(() => imports.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('prices_asset_observed_idx').on(table.assetId, table.observedAt),
    index('prices_import_idx').on(table.importId),
  ],
);

export const marketQuotes = pgTable(
  'market_quotes',
  {
    assetId: uuid('asset_id')
      .primaryKey()
      .references(() => assets.id, { onDelete: 'cascade' }),
    priceUsd: numeric('price_usd', { precision: 36, scale: 18 }).notNull(),
    change24hPct: numeric('change_24h_pct', { precision: 12, scale: 4 }),
    change7dPct: numeric('change_7d_pct', { precision: 12, scale: 4 }),
    change30dPct: numeric('change_30d_pct', { precision: 12, scale: 4 }),
    change1yPct: numeric('change_1y_pct', { precision: 12, scale: 4 }),
    marketCapUsd: numeric('market_cap_usd', { precision: 24, scale: 2 }),
    source: text('source').notNull(),
    liquidityUsd: numeric('liquidity_usd', { precision: 24, scale: 2 }),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('market_quotes_fetched_idx').on(table.fetchedAt)],
);

export const marketHistory = pgTable(
  'market_history',
  {
    cacheKey: text('cache_key').primaryKey(),
    source: text('source').notNull(),
    points: jsonb('points').$type<{ date: string; priceUsd: string }[]>().notNull().default([]),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    failures: integer('failures').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('market_history_fetched_idx').on(table.fetchedAt)],
);

export const pendingOrders = pgTable(
  'pending_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    amountUsd: numeric('amount_usd', { precision: 24, scale: 2 }).notNull(),
    triggerPriceUsd: numeric('trigger_price_usd', { precision: 36, scale: 18 }).notNull(),
    stopLossPct: numeric('stop_loss_pct', { precision: 5, scale: 2 }),
    takeProfitPct: numeric('take_profit_pct', { precision: 6, scale: 2 }),
    status: text('status').notNull().default('pending'),
    lastNotifiedAt: timestamp('last_notified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('pending_orders_user_status_idx').on(table.userId, table.status),
    index('pending_orders_asset_idx').on(table.assetId),
  ],
);

export const portfolioSnapshots = pgTable(
  'portfolio_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    snapshotDate: date('snapshot_date').notNull(),
    cashUsd: numeric('cash_usd', { precision: 24, scale: 8 }).notNull(),
    positionsValueUsd: numeric('positions_value_usd', { precision: 24, scale: 8 }).notNull(),
    equityUsd: numeric('equity_usd', { precision: 24, scale: 8 }).notNull(),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('portfolio_snapshots_user_date_unique').on(table.userId, table.snapshotDate),
    index('portfolio_snapshots_user_date_idx').on(table.userId, table.snapshotDate),
  ],
);

export const portfolioEquityPoints = pgTable(
  'portfolio_equity_points',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bucketAt: timestamp('bucket_at', { withTimezone: true }).notNull(),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
    cashUsd: numeric('cash_usd', { precision: 24, scale: 8 }).notNull(),
    positionsValueUsd: numeric('positions_value_usd', { precision: 24, scale: 8 }).notNull(),
    equityUsd: numeric('equity_usd', { precision: 24, scale: 8 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('portfolio_equity_points_user_bucket_unique').on(table.userId, table.bucketAt),
    index('portfolio_equity_points_user_bucket_idx').on(table.userId, table.bucketAt),
  ],
);

export const marketCandles = pgTable(
  'market_candles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    timeframe: text('timeframe').notNull(),
    openTime: timestamp('open_time', { withTimezone: true }).notNull(),
    open: numeric('open', { precision: 36, scale: 18 }).notNull(),
    high: numeric('high', { precision: 36, scale: 18 }).notNull(),
    low: numeric('low', { precision: 36, scale: 18 }).notNull(),
    close: numeric('close', { precision: 36, scale: 18 }).notNull(),
    volumeUsd: numeric('volume_usd', { precision: 30, scale: 8 }),
    source: text('source').notNull(),
    quality: text('quality').notNull().default('ok'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('market_candles_asset_timeframe_open_unique').on(
      table.assetId,
      table.timeframe,
      table.openTime,
    ),
    index('market_candles_asset_timeframe_open_idx').on(
      table.assetId,
      table.timeframe,
      table.openTime,
    ),
  ],
);

export type Price = typeof prices.$inferSelect;

export type MarketQuote = typeof marketQuotes.$inferSelect;

export type PortfolioEquityPointRecord = typeof portfolioEquityPoints.$inferSelect;
