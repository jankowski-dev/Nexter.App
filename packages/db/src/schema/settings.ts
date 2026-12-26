import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const settings = pgTable(
  'settings',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    baseCurrency: text('base_currency').notNull().default('USD'),
    displayCurrency: text('display_currency').notNull().default('USD'),
    taxMethod: text('tax_method').notNull().default('FIFO'),
    includeGasInCostBasis: boolean('include_gas_in_cost_basis').notNull().default(true),
    timezone: text('timezone').notNull().default('Europe/Minsk'),
    // Keep in sync with AUDIO_MAX_MB_DEFAULT in @nexter/contracts.
    audioMaxMb: integer('audio_max_mb').notNull().default(8),
    marketQuoteIntervalSeconds: integer('market_quote_interval_seconds').notNull().default(60),
    marketCoinGeckoIntervalSeconds: integer('market_coingecko_interval_seconds')
      .notNull()
      .default(600),
    marketMinLiquidityUsd: numeric('market_min_liquidity_usd', { precision: 24, scale: 2 })
      .notNull()
      .default('25000.00'),
    chartDefaultDays: integer('chart_default_days').notNull().default(90),
    chartHistoryRefreshHours: integer('chart_history_refresh_hours').notNull().default(24),
    swapDefaultSlippageBps: integer('swap_default_slippage_bps').notNull().default(50),
    swapMaxSlippageBps: integer('swap_max_slippage_bps').notNull().default(200),
    swapMaxPriceImpactBps: integer('swap_max_price_impact_bps').notNull().default(200),
    swapMaxGasUsd: numeric('swap_max_gas_usd', { precision: 24, scale: 2 })
      .notNull()
      .default('5.00'),
    swapQuoteTtlSeconds: integer('swap_quote_ttl_seconds').notNull().default(15),
    botTickIntervalSeconds: integer('bot_tick_interval_seconds').notNull().default(60),
    botQuoteMaxAgeSeconds: integer('bot_quote_max_age_seconds').notNull().default(300),
    botDefaultBudgetUsd: numeric('bot_default_budget_usd', { precision: 24, scale: 2 })
      .notNull()
      .default('1000.00'),
    botDefaultMaxPositions: integer('bot_default_max_positions').notNull().default(5),
    botDefaultPositionSizePct: integer('bot_default_position_size_pct').notNull().default(20),
    botDefaultFeeBps: integer('bot_default_fee_bps').notNull().default(25),
    botDefaultSlippageBps: integer('bot_default_slippage_bps').notNull().default(10),
    botDefaultDailyLossPct: integer('bot_default_daily_loss_pct').notNull().default(10),
    botDefaultCooldownMinutes: integer('bot_default_cooldown_minutes').notNull().default(15),
    backtestDefaultCapitalUsd: numeric('backtest_default_capital_usd', {
      precision: 24,
      scale: 2,
    })
      .notNull()
      .default('1000.00'),
    backtestDefaultFeeBps: integer('backtest_default_fee_bps').notNull().default(25),
    backtestDefaultSlippageBps: integer('backtest_default_slippage_bps').notNull().default(10),
    backtestDefaultDays: integer('backtest_default_days').notNull().default(365),
    backtestDefaultStopLoss: boolean('backtest_default_stop_loss').notNull().default(true),
    backtestDefaultTakeProfit: boolean('backtest_default_take_profit').notNull().default(true),
    backtestDefaultReinvest: boolean('backtest_default_reinvest').notNull().default(false),
    taskReminderLeadMinutes: integer('task_reminder_lead_minutes').notNull().default(5),
    taskDefaultDueTime: text('task_default_due_time').notNull().default('12:00'),
    autosaveIntervalSeconds: integer('autosave_interval_seconds').notNull().default(10),
    defaultReportPeriod: text('default_report_period').notNull().default('all'),
    dashboardPollSeconds: integer('dashboard_poll_seconds').notNull().default(10),
    portfolioPollSeconds: integer('portfolio_poll_seconds').notNull().default(15),
    watchlistPollSeconds: integer('watchlist_poll_seconds').notNull().default(30),
    reportsPollSeconds: integer('reports_poll_seconds').notNull().default(30),
    notificationsPollSeconds: integer('notifications_poll_seconds').notNull().default(30),
    notifyBotStopped: boolean('notify_bot_stopped').notNull().default(true),
    notifyPositionsClosed: boolean('notify_positions_closed').notNull().default(true),
    notifyTradesClosed: boolean('notify_trades_closed').notNull().default(true),
    viberNotificationsEnabled: boolean('viber_notifications_enabled').notNull().default(true),
    viberTradeClosedEnabled: boolean('viber_trade_closed_enabled').notNull().default(true),
    viberBotStoppedEnabled: boolean('viber_bot_stopped_enabled').notNull().default(true),
    viberCapitalChangeEnabled: boolean('viber_capital_change_enabled').notNull().default(false),
    viberFrequency: text('viber_frequency').notNull().default('instant'),
    viberDigestTime: text('viber_digest_time').notNull().default('20:00'),
    capitalAlertState: jsonb('capital_alert_state')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    // Per-order protection and delayed-buy defaults; not a global automation feature.
    tradeDefaultStopLossPct: integer('automation_default_stop_loss_pct').notNull().default(10),
    tradeDefaultTakeProfitPct: integer('automation_default_take_profit_pct').notNull().default(20),
    tradeDefaultBuyAmountUsd: numeric('automation_default_buy_amount_usd', {
      precision: 24,
      scale: 2,
    })
      .notNull()
      .default('100.00'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'settings_audio_max_mb_range',
      sql`${table.audioMaxMb} >= 1 and ${table.audioMaxMb} <= 20`,
    ),
    check('settings_chart_default_days', sql`${table.chartDefaultDays} in (30, 90, 180, 365)`),
    check(
      'settings_default_report_period',
      sql`${table.defaultReportPeriod} in ('30d', '90d', '365d', 'ytd', 'all')`,
    ),
    check(
      'settings_task_default_due_time',
      sql`${table.taskDefaultDueTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    check(
      'settings_viber_frequency',
      sql`${table.viberFrequency} in ('instant', 'hourly', 'daily')`,
    ),
    check(
      'settings_viber_digest_time',
      sql`${table.viberDigestTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
  ],
);

export const aiSettings = pgTable('ai_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull().default(false),
  provider: text('provider').notNull().default('deepseek'),
  model: text('model').notNull().default('deepseek-flash'),
  reasoning: text('reasoning').notNull().default('fast'),
  temperature: numeric('temperature', { precision: 3, scale: 2 }).notNull().default('0.30'),
  maxTokens: integer('max_tokens').notNull().default(2000),
  fallbackToRaw: boolean('fallback_to_raw').notNull().default(true),
  apiKeyEncrypted: text('api_key_encrypted'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type AiSettingsRecord = typeof aiSettings.$inferSelect;

export type Settings = typeof settings.$inferSelect;

export type NewSettings = typeof settings.$inferInsert;
