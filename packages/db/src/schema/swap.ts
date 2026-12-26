import { sql } from 'drizzle-orm';
import {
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
import { accounts, assets, tradeGroups, transactions } from './accounting';
import { users } from './auth';

export type SwapStatus =
  | 'QUOTED'
  | 'BUILT'
  | 'APPROVAL_REQUIRED'
  | 'READY'
  | 'AWAITING_SIGNATURE'
  | 'SUBMITTED'
  | 'PENDING'
  | 'CONFIRMED'
  | 'FAILED'
  | 'REPLACED'
  | 'DROPPED'
  | 'EXPIRED'
  | 'CANCELLED';

export type SwapReconciliationState =
  | 'PENDING'
  | 'MATCHED'
  | 'ACCOUNTING'
  | 'DONE'
  | 'NOT_FOUND'
  | 'CHAIN_UNKNOWN'
  | 'REPAIRING'
  | 'ACTION_REQUIRED'
  | 'MANUALLY_SETTLED'
  | 'LEGACY'
  | 'FAILED';

export const swapOrders = pgTable(
  'swap_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    chain: text('chain').notNull(),
    walletAddress: text('wallet_address'),
    tokenIn: text('token_in').notNull(),
    tokenOut: text('token_out').notNull(),
    tokenInSymbol: text('token_in_symbol').notNull(),
    tokenOutSymbol: text('token_out_symbol').notNull(),
    amountIn: numeric('amount_in', { precision: 36, scale: 18 }).notNull(),
    amountInUsd: numeric('amount_in_usd', { precision: 24, scale: 8 }),
    amountOut: numeric('amount_out', { precision: 36, scale: 18 }).notNull(),
    builtAmountOut: numeric('built_amount_out', { precision: 36, scale: 0 }),
    executedAmountIn: numeric('executed_amount_in', { precision: 36, scale: 18 }),
    executedAmountOut: numeric('executed_amount_out', { precision: 36, scale: 18 }),
    minOut: numeric('min_out', { precision: 36, scale: 18 }).notNull(),
    slippageBps: integer('slippage_bps').notNull(),
    stopLossPct: numeric('stop_loss_pct', { precision: 5, scale: 2 }),
    takeProfitPct: numeric('take_profit_pct', { precision: 6, scale: 2 }),
    priceImpactBps: integer('price_impact_bps'),
    routeId: text('route_id'),
    routeSummary: jsonb('route_summary').notNull(),
    routerAddress: text('router_address'),
    calldata: text('calldata'),
    transactionValue: numeric('transaction_value', { precision: 78, scale: 0 }),
    gasEstimate: numeric('gas_estimate', { precision: 24, scale: 0 }),
    gasUsd: numeric('gas_usd', { precision: 24, scale: 8 }),
    txHash: text('tx_hash'),
    nonce: integer('nonce'),
    deadline: integer('deadline'),
    confirmations: integer('confirmations').notNull().default(0),
    blockNumber: integer('block_number'),
    networkFeeWei: numeric('network_fee_wei', { precision: 78, scale: 0 }),
    networkFeeUsd: numeric('network_fee_usd', { precision: 24, scale: 8 }),
    accountingTransactionId: uuid('accounting_transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    tradeGroupId: uuid('trade_group_id').references(() => tradeGroups.id, {
      onDelete: 'set null',
    }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    status: text('status').$type<SwapStatus>().notNull().default('QUOTED'),
    errors: jsonb('errors')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    quoteExpiresAt: timestamp('quote_expires_at', { withTimezone: true }).notNull(),
    builtAt: timestamp('built_at', { withTimezone: true }),
    builtBlockNumber: integer('built_block_number'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    reconciliationState: text('reconciliation_state')
      .$type<SwapReconciliationState>()
      .notNull()
      .default('PENDING'),
    reconciliationCheckedAt: timestamp('reconciliation_checked_at', { withTimezone: true }),
    reconciliationError: text('reconciliation_error'),
    matchedBy: text('matched_by').$type<'wallet' | 'watcher' | 'manual'>(),
    reconciliationAttempts: integer('reconciliation_attempts').notNull().default(0),
    manuallySettledAt: timestamp('manually_settled_at', { withTimezone: true }),
    manualTransactionId: uuid('manual_transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('swap_orders_user_created_idx').on(table.userId, table.createdAt),
    index('swap_orders_status_idx').on(table.status),
    uniqueIndex('swap_orders_tx_hash_unique')
      .on(table.txHash)
      .where(sql`${table.txHash} is not null`),
  ],
);

export const swapOrderEvidence = pgTable(
  'swap_order_evidence',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => swapOrders.id, { onDelete: 'cascade' }),
    txHash: text('tx_hash').notNull(),
    transferIds: jsonb('transfer_ids')
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    matchType: text('match_type').notNull(),
    confidence: numeric('confidence', { precision: 5, scale: 2 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('swap_order_evidence_order_tx_unique').on(table.orderId, table.txHash),
    index('swap_order_evidence_order_idx').on(table.orderId),
  ],
);

export const swapAccountingRepairs = pgTable(
  'swap_accounting_repairs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => swapOrders.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    lastError: text('last_error'),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
    blockedByOrderId: uuid('blocked_by_order_id').references(() => swapOrders.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('swap_accounting_repairs_due_idx').on(table.status, table.nextAttemptAt)],
);

export const swapOrderCloseGroups = pgTable(
  'swap_order_close_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => swapOrders.id, { onDelete: 'cascade' }),
    tradeGroupId: uuid('trade_group_id').references(() => tradeGroups.id, {
      onDelete: 'set null',
    }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    expectedAmount: numeric('expected_amount', { precision: 36, scale: 18 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('swap_order_close_groups_order_idx').on(table.orderId),
    uniqueIndex('swap_order_close_groups_order_group_unique').on(table.orderId, table.tradeGroupId),
  ],
);

export const swapEvents = pgTable(
  'swap_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => swapOrders.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    payload: jsonb('payload')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('swap_events_order_created_idx').on(table.orderId, table.createdAt)],
);

export const tokenApprovals = pgTable(
  'token_approvals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => swapOrders.id, { onDelete: 'cascade' }),
    chain: text('chain').notNull(),
    walletAddress: text('wallet_address').notNull(),
    tokenAddress: text('token_address').notNull(),
    spenderAddress: text('spender_address').notNull(),
    amountWei: numeric('amount_wei', { precision: 78, scale: 0 }).notNull(),
    calldata: text('calldata'),
    status: text('status').notNull().default('BUILT'),
    txHash: text('tx_hash'),
    blockNumber: integer('block_number'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  },
  (table) => [
    index('token_approvals_user_created_idx').on(table.userId, table.createdAt),
    index('token_approvals_order_idx').on(table.orderId),
    uniqueIndex('token_approvals_tx_hash_unique')
      .on(table.txHash)
      .where(sql`${table.txHash} is not null`),
    uniqueIndex('token_approvals_active_unique')
      .on(table.orderId, table.tokenAddress, table.spenderAddress)
      .where(sql`${table.status} in ('BUILT', 'SUBMITTED', 'CONFIRMED')`),
  ],
);

export type SwapOrder = typeof swapOrders.$inferSelect;

export type SwapEvent = typeof swapEvents.$inferSelect;

export type TokenApproval = typeof tokenApprovals.$inferSelect;
