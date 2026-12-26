import { sql } from 'drizzle-orm';
import {
  boolean,
  type AnyPgColumn,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  customType,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

/** PostgreSQL `bytea` for the persisted gzip candle snapshot. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const sandboxTokens = pgTable(
  'sandbox_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    tokenKey: text('token_key').notNull(),
    symbol: text('symbol').notNull(),
    name: text('name').notNull(),
    chain: text('chain').notNull(),
    contractAddress: text('contract_address'),
    coingeckoId: text('coingecko_id'),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('sandbox_tokens_user_token_unique').on(table.userId, table.tokenKey)],
);

export const sandboxCandles = pgTable(
  'sandbox_candles',
  {
    tokenKey: text('token_key').notNull(),
    timeframe: text('timeframe').notNull(),
    openTime: timestamp('open_time', { withTimezone: true }).notNull(),
    open: numeric('open', { precision: 30, scale: 18 }).notNull(),
    high: numeric('high', { precision: 30, scale: 18 }).notNull(),
    low: numeric('low', { precision: 30, scale: 18 }).notNull(),
    close: numeric('close', { precision: 30, scale: 18 }).notNull(),
    volumeUsd: numeric('volume_usd', { precision: 30, scale: 18 }).notNull().default('0'),
    source: text('source').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'sandbox_candles_pk',
      columns: [table.tokenKey, table.timeframe, table.openTime],
    }),
    index('sandbox_candles_token_time_idx').on(table.tokenKey, table.openTime),
  ],
);

export const strategyPresets = pgTable(
  'strategy_presets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    strategyKey: text('strategy_key').notNull(),
    strategyVersion: integer('strategy_version').notNull(),
    name: text('name').notNull(),
    params: jsonb('params').$type<Record<string, unknown>>().notNull(),
    status: text('status').notNull().default('draft'),
    sourceRunId: uuid('source_run_id').references((): AnyPgColumn => sandboxReplays.id, {
      onDelete: 'set null',
    }),
    promotedAt: timestamp('promoted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('strategy_presets_user_created_idx').on(table.userId, table.createdAt),
    index('strategy_presets_user_status_idx').on(table.userId, table.status),
    check(
      'strategy_presets_status_check',
      sql`${table.status} in ('draft', 'testing', 'promising', 'promoted', 'archived')`,
    ),
    check('strategy_presets_version_check', sql`${table.strategyVersion} > 0`),
    check('strategy_presets_name_length', sql`char_length(${table.name}) between 1 and 80`),
    check('strategy_presets_params_object', sql`jsonb_typeof(${table.params}) = 'object'`),
  ],
);

export const sandboxReplays = pgTable(
  'sandbox_replays',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    status: text('status').notNull().default('queued'),
    strategyKey: text('strategy_key'),
    strategyVersion: integer('strategy_version'),
    strategyParams: jsonb('strategy_params').$type<Record<string, unknown>>(),
    presetId: uuid('preset_id').references((): AnyPgColumn => strategyPresets.id, {
      onDelete: 'set null',
    }),
    verdict: text('verdict').notNull().default('none'),
    favorite: boolean('favorite').notNull().default(false),
    notes: text('notes'),
    tokenKeys: jsonb('token_keys').$type<string[]>().notNull(),
    periodDays: integer('period_days').notNull(),
    fromTime: timestamp('from_time', { withTimezone: true }).notNull(),
    toTime: timestamp('to_time', { withTimezone: true }).notNull(),
    initialCapitalUsd: numeric('initial_capital_usd', { precision: 18, scale: 2 }).notNull(),
    seed: integer('seed').notNull().default(7),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull(),
    paper: jsonb('paper').$type<Record<string, unknown>>().notNull(),
    report: jsonb('report').$type<Record<string, unknown>>(),
    reportHash: text('report_hash'),
    eventCount: integer('event_count'),
    eventHash: text('event_hash'),
    dataSnapshotId: text('data_snapshot_id'),
    candleSnapshot: bytea('candle_snapshot'),
    candleSnapshotHash: text('candle_snapshot_hash'),
    error: text('error'),
    queuedAt: timestamp('queued_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('sandbox_replays_user_created_idx').on(table.userId, table.createdAt),
    index('sandbox_replays_status_queued_idx').on(table.status, table.queuedAt),
    index('sandbox_replays_user_archived_idx').on(table.userId, table.archivedAt),
    index('sandbox_replays_preset_idx').on(table.presetId),
    check(
      'sandbox_replays_status_check',
      sql`${table.status} in ('queued', 'running', 'completed', 'failed', 'cancelled')`,
    ),
    check(
      'sandbox_replays_verdict_check',
      sql`${table.verdict} in ('none', 'promising', 'rejected', 'promoted')`,
    ),
    check(
      'sandbox_replays_strategy_version_check',
      sql`${table.strategyVersion} is null or ${table.strategyVersion} > 0`,
    ),
    check(
      'sandbox_replays_strategy_params_object',
      sql`${table.strategyParams} is null or jsonb_typeof(${table.strategyParams}) = 'object'`,
    ),
    check(
      'sandbox_replays_notes_length',
      sql`${table.notes} is null or char_length(${table.notes}) <= 2000`,
    ),
    check('sandbox_replays_period_days_check', sql`${table.periodDays} in (30, 90, 180)`),
    check('sandbox_replays_capital_positive', sql`${table.initialCapitalUsd} > 0`),
    check('sandbox_replays_name_length', sql`char_length(${table.name}) between 1 and 80`),
    check(
      'sandbox_replays_token_keys_count',
      sql`jsonb_typeof(${table.tokenKeys}) = 'array' and jsonb_array_length(${table.tokenKeys}) between 1 and 3`,
    ),
  ],
);

export type SandboxTokenRecord = typeof sandboxTokens.$inferSelect;

export type SandboxCandleRecord = typeof sandboxCandles.$inferSelect;

export type SandboxReplayRecord = typeof sandboxReplays.$inferSelect;

export type StrategyPresetRecord = typeof strategyPresets.$inferSelect;
