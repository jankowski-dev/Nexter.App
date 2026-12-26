import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { assets } from './accounting';
import { users } from './auth';

export const aiProfiles = pgTable(
  'ai_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull().default('AI Trading'),
    enabled: boolean('enabled').notNull().default(true),
    budgetUsd: numeric('budget_usd', { precision: 24, scale: 8 }).notNull().default('10000'),
    cashUsd: numeric('cash_usd', { precision: 24, scale: 8 }).notNull().default('10000'),
    reservedUsd: numeric('reserved_usd', { precision: 24, scale: 8 }).notNull().default('0'),
    maxWorkers: integer('max_workers').notNull().default(10),
    maxWorkerAllocationPct: integer('max_worker_allocation_pct').notNull().default(25),
    maxTokenExposurePct: integer('max_token_exposure_pct').notNull().default(20),
    maxInvestedPct: integer('max_invested_pct').notNull().default(80),
    riskPerTradePct: numeric('risk_per_trade_pct', { precision: 6, scale: 2 })
      .notNull()
      .default('1'),
    dailyLossLimitPct: numeric('daily_loss_limit_pct', { precision: 6, scale: 2 })
      .notNull()
      .default('3'),
    maxDrawdownPct: numeric('max_drawdown_pct', { precision: 6, scale: 2 }).notNull().default('10'),
    maxAiSpendUsd: numeric('max_ai_spend_usd', { precision: 18, scale: 2 }).notNull().default('5'),
    maxBacktestsPerDay: integer('max_backtests_per_day').notNull().default(200),
    workerMaxTokens: integer('worker_max_tokens').notNull().default(5),
    modelSettings: jsonb('model_settings')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({ model: 'deepseek-flash', temperature: 0.2, maxTokens: 2000, timeoutSeconds: 60 }),
    schedule: jsonb('schedule')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({ weeklyReview: true, weeklyDay: 0, weeklyHour: 3, events: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ai_profiles_user_name_unique').on(table.userId, table.name),
    index('ai_profiles_user_idx').on(table.userId),
  ],
);

export const aiProfileTokens = pgTable(
  'ai_profile_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    timeframes: text('timeframes')
      .array()
      .notNull()
      .default(sql`'{1h,1d}'::text[]`),
    priority: integer('priority').notNull().default(0),
    maxAllocationPct: numeric('max_allocation_pct', { precision: 6, scale: 2 }),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ai_profile_tokens_profile_asset_unique').on(table.profileId, table.assetId),
    index('ai_profile_tokens_profile_idx').on(table.profileId),
  ],
);

export const aiServiceConfigs = pgTable(
  'ai_service_configs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    service: text('service').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    concurrency: integer('concurrency').notNull().default(2),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ai_service_configs_profile_service_unique').on(table.profileId, table.service),
  ],
);

export const aiPipelineRuns = pgTable(
  'ai_pipeline_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    trigger: text('trigger').notNull().default('manual'),
    status: text('status').notNull().default('queued'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    summary: jsonb('summary').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ai_pipeline_runs_profile_created_idx').on(table.profileId, table.createdAt)],
);

export const aiJobs = pgTable(
  'ai_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    runId: uuid('run_id')
      .notNull()
      .references(() => aiPipelineRuns.id, { onDelete: 'cascade' }),
    service: text('service').notNull(),
    stage: text('stage').notNull(),
    assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
    timeframe: text('timeframe'),
    status: text('status').notNull().default('queued'),
    priority: integer('priority').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    runAt: timestamp('run_at', { withTimezone: true }).notNull().defaultNow(),
    lockedBy: text('locked_by'),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    heartbeatAt: timestamp('heartbeat_at', { withTimezone: true }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    artifactId: uuid('artifact_id'),
    error: text('error'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ai_jobs_idempotency_key_unique').on(table.idempotencyKey),
    index('ai_jobs_queue_idx').on(table.status, table.runAt, table.priority),
    index('ai_jobs_run_idx').on(table.runId),
    index('ai_jobs_profile_status_idx').on(table.profileId, table.status),
  ],
);

export const aiArtifacts = pgTable(
  'ai_artifacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    runId: uuid('run_id').notNull(),
    jobId: uuid('job_id'),
    type: text('type').notNull(),
    version: text('version').notNull().default('v1'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    hash: text('hash').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (table) => [
    index('ai_artifacts_run_type_idx').on(table.runId, table.type),
    index('ai_artifacts_hash_idx').on(table.hash),
  ],
);

export const aiCandidates = pgTable(
  'ai_candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    runId: uuid('run_id').notNull(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    timeframe: text('timeframe').notNull(),
    strategyKey: text('strategy_key').notNull(),
    params: jsonb('params').$type<Record<string, unknown>>().notNull().default({}),
    aiScore: numeric('ai_score', { precision: 8, scale: 4 }),
    aiConfidence: numeric('ai_confidence', { precision: 6, scale: 4 }),
    aiRationale: text('ai_rationale'),
    metrics: jsonb('metrics').$type<Record<string, unknown>>().notNull().default({}),
    policyScore: numeric('policy_score', { precision: 8, scale: 4 }),
    status: text('status').notNull().default('proposed'),
    workerId: uuid('worker_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ai_candidates_profile_status_idx').on(table.profileId, table.status),
    index('ai_candidates_asset_timeframe_idx').on(table.assetId, table.timeframe),
  ],
);

export const aiReports = pgTable(
  'ai_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    periodFrom: date('period_from').notNull(),
    periodTo: date('period_to').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ai_reports_profile_created_idx').on(table.profileId, table.createdAt)],
);

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => aiProfiles.id, { onDelete: 'cascade' }),
    runId: uuid('run_id'),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    costUsd: numeric('cost_usd', { precision: 18, scale: 8 }).notNull().default('0'),
    latencyMs: integer('latency_ms').notNull().default(0),
    purpose: text('purpose').notNull().default('analysis'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ai_usage_profile_created_idx').on(table.profileId, table.createdAt)],
);

export const tradingBots = pgTable(
  'trading_bots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    strategyKey: text('strategy_key').notNull(),
    strategyParams: jsonb('strategy_params').$type<Record<string, unknown>>().notNull().default({}),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    icon: text('icon'),
    origin: text('origin').notNull().default('manual'),
    aiProfileId: uuid('ai_profile_id').references(() => aiProfiles.id, { onDelete: 'set null' }),
    aiCandidateId: uuid('ai_candidate_id'),
    evaluationTimeframe: text('evaluation_timeframe'),
    allocationUsd: numeric('allocation_usd', { precision: 24, scale: 8 }),
    isolatedBudget: boolean('isolated_budget').notNull().default(false),
    strategySource: text('strategy_source').notNull().default('manual'),
    status: text('status').notNull().default('draft'),
    budgetUsd: numeric('budget_usd', { precision: 24, scale: 8 }).notNull(),
    cashUsd: numeric('cash_usd', { precision: 24, scale: 8 }).notNull(),
    maxPositions: integer('max_positions').notNull().default(5),
    positionSizePct: numeric('position_size_pct', { precision: 5, scale: 2 })
      .notNull()
      .default('20'),
    feeBps: integer('fee_bps').notNull().default(25),
    slippageBps: integer('slippage_bps').notNull().default(10),
    maxDailyLossPct: numeric('max_daily_loss_pct', { precision: 5, scale: 2 })
      .notNull()
      .default('10'),
    cooldownMinutes: integer('cooldown_minutes').notNull().default(15),
    peakEquityUsd: numeric('peak_equity_usd', { precision: 24, scale: 8 }).notNull().default('0'),
    maxDrawdownPct: numeric('max_drawdown_pct', { precision: 5, scale: 2 }).notNull().default('0'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
    lastTickAt: timestamp('last_tick_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('trading_bots_user_name_unique')
      .on(table.userId, table.name)
      .where(sql`${table.archivedAt} is null`),
    index('trading_bots_user_idx').on(table.userId),
    index('trading_bots_status_idx').on(table.status),
    index('trading_bots_ai_profile_idx').on(table.aiProfileId),
  ],
);

export const botTokens = pgTable(
  'bot_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => tradingBots.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('bot_tokens_bot_asset_unique').on(table.botId, table.assetId),
    index('bot_tokens_asset_idx').on(table.assetId),
  ],
);

export const botPositions = pgTable(
  'bot_positions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => tradingBots.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 36, scale: 18 }).notNull(),
    avgCostUsd: numeric('avg_cost_usd', { precision: 24, scale: 8 }).notNull(),
    costBasisUsd: numeric('cost_basis_usd', { precision: 24, scale: 8 }).notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('bot_positions_bot_asset_unique').on(table.botId, table.assetId),
    index('bot_positions_bot_idx').on(table.botId),
  ],
);

export const botTrades = pgTable(
  'bot_trades',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => tradingBots.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    side: text('side').notNull(),
    amount: numeric('amount', { precision: 36, scale: 18 }).notNull(),
    priceUsd: numeric('price_usd', { precision: 36, scale: 18 }).notNull(),
    usdValue: numeric('usd_value', { precision: 24, scale: 8 }).notNull(),
    feeUsd: numeric('fee_usd', { precision: 24, scale: 8 }).notNull(),
    slippageUsd: numeric('slippage_usd', { precision: 24, scale: 8 }).notNull(),
    realizedPnlUsd: numeric('realized_pnl_usd', { precision: 24, scale: 8 }).notNull().default('0'),
    reason: text('reason').notNull().default(''),
    signal: jsonb('signal').$type<Record<string, unknown>>().notNull().default({}),
    executedAt: timestamp('executed_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('bot_trades_bot_time_idx').on(table.botId, table.executedAt)],
);

export const botEquitySnapshots = pgTable(
  'bot_equity_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => tradingBots.id, { onDelete: 'cascade' }),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
    cashUsd: numeric('cash_usd', { precision: 24, scale: 8 }).notNull(),
    positionsValueUsd: numeric('positions_value_usd', { precision: 24, scale: 8 }).notNull(),
    equityUsd: numeric('equity_usd', { precision: 24, scale: 8 }).notNull(),
    realizedPnlUsd: numeric('realized_pnl_usd', { precision: 24, scale: 8 }).notNull(),
    unrealizedPnlUsd: numeric('unrealized_pnl_usd', { precision: 24, scale: 8 }).notNull(),
  },
  (table) => [
    index('bot_equity_bot_time_idx').on(table.botId, table.capturedAt),
    index('bot_equity_time_idx').on(table.capturedAt),
  ],
);

export const botEvents = pgTable(
  'bot_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => tradingBots.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    message: text('message').notNull().default(''),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('bot_events_bot_time_idx').on(table.botId, table.createdAt),
    index('bot_events_time_idx').on(table.createdAt),
  ],
);

export const botSignals = pgTable(
  'bot_signals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    botId: uuid('bot_id')
      .notNull()
      .references(() => tradingBots.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    priceUsd: numeric('price_usd', { precision: 36, scale: 18 }),
    change24hPct: numeric('change_24h_pct', { precision: 12, scale: 4 }),
    action: text('action').notNull().default('hold'),
    reason: text('reason').notNull().default(''),
    hasPosition: boolean('has_position').notNull().default(false),
    strategyState: jsonb('strategy_state').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('bot_signals_bot_asset_unique').on(table.botId, table.assetId),
    index('bot_signals_bot_idx').on(table.botId),
  ],
);

export const botBacktestRuns = pgTable(
  'bot_backtest_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    strategyKey: text('strategy_key').notNull(),
    strategyParams: jsonb('strategy_params').$type<Record<string, unknown>>().notNull().default({}),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    days: integer('days').notNull(),
    source: text('source').notNull(),
    useStopLoss: boolean('use_stop_loss').notNull().default(true),
    useTakeProfit: boolean('use_take_profit').notNull().default(true),
    reinvestProfit: boolean('reinvest_profit').notNull().default(false),
    initialCapitalUsd: numeric('initial_capital_usd', { precision: 24, scale: 8 }).notNull(),
    finalEquityUsd: numeric('final_equity_usd', { precision: 24, scale: 8 }).notNull(),
    totalPnlUsd: numeric('total_pnl_usd', { precision: 24, scale: 8 }).notNull(),
    totalReturnPct: numeric('total_return_pct', { precision: 12, scale: 4 }).notNull(),
    grossProfitUsd: numeric('gross_profit_usd', { precision: 24, scale: 8 }).notNull(),
    grossLossUsd: numeric('gross_loss_usd', { precision: 24, scale: 8 }).notNull(),
    profitFactor: numeric('profit_factor', { precision: 12, scale: 4 }),
    winRate: numeric('win_rate', { precision: 12, scale: 4 }),
    tradesCount: integer('trades_count').notNull(),
    wins: integer('wins').notNull(),
    losses: integer('losses').notNull(),
    maxDrawdownPct: numeric('max_drawdown_pct', { precision: 12, scale: 4 }).notNull(),
    buyHoldReturnPct: numeric('buy_hold_return_pct', { precision: 12, scale: 4 }),
    candles: jsonb('candles').$type<unknown[]>().notNull(),
    trades: jsonb('trades').$type<unknown[]>().notNull(),
    equityCurve: jsonb('equity_curve').$type<unknown[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('bot_backtests_user_strategy_time_idx').on(
      table.userId,
      table.strategyKey,
      table.createdAt,
    ),
    index('bot_backtests_asset_time_idx').on(table.assetId, table.createdAt),
  ],
);

export const botQuoteSamples = pgTable(
  'bot_quote_samples',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    priceUsd: numeric('price_usd', { precision: 36, scale: 18 }).notNull(),
    change24hPct: numeric('change_24h_pct', { precision: 12, scale: 4 }),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('bot_quote_samples_asset_time_idx').on(table.assetId, table.capturedAt),
    index('bot_quote_samples_time_idx').on(table.capturedAt),
  ],
);

export type TradingBotRecord = typeof tradingBots.$inferSelect;

export type BotTokenRecord = typeof botTokens.$inferSelect;

export type BotPositionRecord = typeof botPositions.$inferSelect;

export type BotTradeRecord = typeof botTrades.$inferSelect;

export type BotEquitySnapshotRecord = typeof botEquitySnapshots.$inferSelect;

export type BotEventRecord = typeof botEvents.$inferSelect;

export type BotSignalRecord = typeof botSignals.$inferSelect;

export type BotBacktestRunRecord = typeof botBacktestRuns.$inferSelect;

export type BotQuoteSampleRecord = typeof botQuoteSamples.$inferSelect;
