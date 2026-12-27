import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { users } from './auth';

export type AccountType = 'wallet' | 'external' | 'income' | 'expense' | 'equity';

export type TransactionType =
  'trade' | 'transfer' | 'deposit' | 'withdrawal' | 'fee' | 'income' | 'adjustment';

export type TransactionSubtype =
  'buy' | 'sell' | 'swap' | 'transfer' | 'deposit' | 'withdrawal' | 'fee' | 'income' | 'adjustment';

export type TransactionSource = 'manual' | 'notion' | 'onchain' | 'kyberswap' | 'system';

export type TradeGroupStatus = 'open' | 'partial' | 'closed' | 'reserve' | 'for_sale';

export type ReconciliationStatus = 'RUNNING' | 'COMPLETED' | 'FAILED';

export type ReconciliationItemStatus =
  'MATCH' | 'MISMATCH' | 'MISSING_ONCHAIN' | 'MISSING_LEDGER' | 'UNSUPPORTED';

export const chains = pgTable(
  'chains',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('chains_code_unique').on(table.code)],
);

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chainId: uuid('chain_id')
      .notNull()
      .references(() => chains.id, { onDelete: 'restrict' }),
    symbol: text('symbol').notNull(),
    name: text('name').notNull(),
    contractAddress: text('contract_address'),
    decimals: integer('decimals').notNull().default(18),
    coingeckoId: text('coingecko_id'),
    logoUrl: text('logo_url'),
    isStablecoin: boolean('is_stablecoin').notNull().default(false),
    isCashEquivalent: boolean('is_cash_equivalent').notNull().default(false),
    isVerified: boolean('is_verified').notNull().default(false),
    sourceId: text('source_id'),
    dataQuality: jsonb('data_quality').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('assets_chain_symbol_unique').on(table.chainId, table.symbol),
    index('assets_chain_id_idx').on(table.chainId),
  ],
);

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').$type<AccountType>().notNull(),
    chainId: uuid('chain_id').references(() => chains.id, { onDelete: 'restrict' }),
    isSystem: boolean('is_system').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('accounts_user_name_unique').on(table.userId, table.name),
    index('accounts_user_id_idx').on(table.userId),
  ],
);

export const watchedAddresses = pgTable(
  'watched_addresses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chain: text('chain').notNull(),
    address: text('address').notNull(),
    label: text('label'),
    enabled: boolean('enabled').notNull().default(true),
    lastIndexedBlock: integer('last_indexed_block'),
    lastIndexedAt: timestamp('last_indexed_at', { withTimezone: true }),
    lastIndexedBlockHash: text('last_indexed_block_hash'),
    lastIndexError: text('last_index_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('watched_addresses_user_chain_address_unique').on(
      table.userId,
      table.chain,
      table.address,
    ),
    index('watched_addresses_user_chain_idx').on(table.userId, table.chain),
  ],
);

export const indexedTransfers = pgTable(
  'indexed_transfers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chain: text('chain').notNull(),
    eventKey: text('event_key').notNull(),
    txHash: text('tx_hash').notNull(),
    logIndex: integer('log_index').notNull(),
    blockNumber: integer('block_number').notNull(),
    blockHash: text('block_hash'),
    fromAddress: text('from_address').notNull(),
    toAddress: text('to_address').notNull(),
    assetAddress: text('asset_address'),
    amount: numeric('amount', { precision: 78, scale: 0 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('indexed_transfers_event_key_unique').on(table.eventKey),
    index('indexed_transfers_chain_block_idx').on(table.chain, table.blockNumber),
    index('indexed_transfers_from_idx').on(table.chain, table.fromAddress),
    index('indexed_transfers_to_idx').on(table.chain, table.toAddress),
  ],
);

export const indexedTransactions = pgTable(
  'indexed_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chain: text('chain').notNull(),
    txHash: text('tx_hash').notNull(),
    blockNumber: integer('block_number').notNull(),
    blockHash: text('block_hash'),
    fromAddress: text('from_address').notNull(),
    toAddress: text('to_address'),
    value: numeric('value', { precision: 78, scale: 0 }).notNull().default('0'),
    input: text('input'),
    status: boolean('status'),
    gasUsed: numeric('gas_used', { precision: 78, scale: 0 }),
    effectiveGasPrice: numeric('effective_gas_price', { precision: 78, scale: 0 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('indexed_transactions_chain_tx_unique').on(table.chain, table.txHash),
    index('indexed_transactions_chain_block_idx').on(table.chain, table.blockNumber),
    index('indexed_transactions_from_idx').on(table.chain, table.fromAddress),
  ],
);

export const reconciliationRuns = pgTable(
  'reconciliation_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chain: text('chain').notNull(),
    status: text('status').$type<ReconciliationStatus>().notNull().default('RUNNING'),
    blockNumber: integer('block_number'),
    summary: jsonb('summary').$type<Record<string, unknown>>().notNull().default({}),
    error: text('error'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    index('reconciliation_runs_user_chain_idx').on(table.userId, table.chain, table.startedAt),
  ],
);

export const reconciliationItems = pgTable(
  'reconciliation_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => reconciliationRuns.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    contractAddress: text('contract_address'),
    ledgerBalance: numeric('ledger_balance', { precision: 36, scale: 18 }).notNull(),
    onchainBalance: numeric('onchain_balance', { precision: 36, scale: 18 }).notNull(),
    delta: numeric('delta', { precision: 36, scale: 18 }).notNull(),
    status: text('status').$type<ReconciliationItemStatus>().notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('reconciliation_items_run_idx').on(table.runId)],
);

export const tradeGroups = pgTable(
  'trade_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    status: text('status').$type<TradeGroupStatus>().notNull().default('open'),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    notes: text('notes'),
    stopLossPct: numeric('stop_loss_pct', { precision: 5, scale: 2 }),
    takeProfitPct: numeric('take_profit_pct', { precision: 6, scale: 2 }),
    lastProtectionEventKey: text('last_protection_event_key'),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('trade_groups_user_id_idx').on(table.userId),
    index('trade_groups_asset_id_idx').on(table.assetId),
  ],
);

export const imports = pgTable(
  'imports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: text('source').notNull().default('notion'),
    status: text('status').notNull().default('preview'),
    sourceHash: text('source_hash').notNull(),
    fileName: text('file_name'),
    summary: jsonb('summary').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    committedAt: timestamp('committed_at', { withTimezone: true }),
    rolledBackAt: timestamp('rolled_back_at', { withTimezone: true }),
  },
  (table) => [
    index('imports_user_idx').on(table.userId, table.createdAt),
    uniqueIndex('imports_user_source_hash_unique').on(table.userId, table.source, table.sourceHash),
  ],
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<TransactionType>().notNull(),
    subtype: text('subtype').$type<TransactionSubtype>().notNull(),
    source: text('source').$type<TransactionSource>().notNull().default('manual'),
    sourceId: text('source_id'),
    importId: uuid('import_id').references(() => imports.id, { onDelete: 'set null' }),
    dataQuality: jsonb('data_quality').$type<Record<string, unknown>>().notNull().default({}),
    tradeGroupId: uuid('trade_group_id').references(() => tradeGroups.id, {
      onDelete: 'set null',
    }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    notes: text('notes'),
    feesUsd: numeric('fees_usd', { precision: 24, scale: 8 }).notNull().default('0'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('transactions_user_time_idx').on(table.userId, table.occurredAt),
    index('transactions_trade_group_idx').on(table.tradeGroupId),
    index('transactions_import_idx').on(table.importId),
    uniqueIndex('transactions_source_unique')
      .on(table.userId, table.source, table.sourceId)
      .where(sql`${table.sourceId} is not null`),
  ],
);

export const importRows = pgTable(
  'import_rows',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    importId: uuid('import_id')
      .notNull()
      .references(() => imports.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    sourceId: text('source_id').notNull(),
    sourceHash: text('source_hash').notNull(),
    status: text('status').notNull().default('pending'),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    transactionId: uuid('transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('import_rows_source_unique').on(table.importId, table.entityType, table.sourceId),
    index('import_rows_import_idx').on(table.importId),
  ],
);

export const postings = pgTable(
  'postings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 36, scale: 18 }).notNull(),
    usdValue: numeric('usd_value', { precision: 24, scale: 8 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('postings_transaction_idx').on(table.transactionId),
    index('postings_account_asset_idx').on(table.accountId, table.assetId),
  ],
);

export const tradeDetails = pgTable(
  'trade_details',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tradeGroupId: uuid('trade_group_id')
      .notNull()
      .references(() => tradeGroups.id, { onDelete: 'cascade' }),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    referencePriceUsd: numeric('reference_price_usd', { precision: 24, scale: 8 }),
    executionCostUsd: numeric('execution_cost_usd', { precision: 24, scale: 8 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('trade_details_group_idx').on(table.tradeGroupId),
    index('trade_details_transaction_idx').on(table.transactionId),
  ],
);

export const lots = pgTable(
  'lots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    tradeGroupId: uuid('trade_group_id').references(() => tradeGroups.id, {
      onDelete: 'set null',
    }),
    acquisitionTransactionId: uuid('acquisition_transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 36, scale: 18 }).notNull(),
    remainingAmount: numeric('remaining_amount', { precision: 36, scale: 18 }).notNull(),
    costBasisUsd: numeric('cost_basis_usd', { precision: 24, scale: 8 }).notNull(),
    remainingCostBasisUsd: numeric('remaining_cost_basis_usd', {
      precision: 24,
      scale: 8,
    }).notNull(),
    acquiredAt: timestamp('acquired_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('lots_user_asset_idx').on(table.userId, table.assetId),
    index('lots_remaining_idx').on(table.remainingAmount),
    index('lots_group_idx').on(table.tradeGroupId),
  ],
);

export const lotConsumptions = pgTable(
  'lot_consumptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lotId: uuid('lot_id')
      .notNull()
      .references(() => lots.id, { onDelete: 'restrict' }),
    disposalTransactionId: uuid('disposal_transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 36, scale: 18 }).notNull(),
    costBasisUsd: numeric('cost_basis_usd', { precision: 24, scale: 8 }).notNull(),
    proceedsUsd: numeric('proceeds_usd', { precision: 24, scale: 8 }).notNull(),
    realizedPnlUsd: numeric('realized_pnl_usd', { precision: 24, scale: 8 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('lot_consumptions_lot_idx').on(table.lotId),
    index('lot_consumptions_transaction_idx').on(table.disposalTransactionId),
  ],
);

export type Chain = typeof chains.$inferSelect;

export type Asset = typeof assets.$inferSelect;

export type Account = typeof accounts.$inferSelect;

export type TradeGroup = typeof tradeGroups.$inferSelect;

export type Transaction = typeof transactions.$inferSelect;

export type Posting = typeof postings.$inferSelect;

export type TradeDetail = typeof tradeDetails.$inferSelect;

export type Lot = typeof lots.$inferSelect;

export type LotConsumption = typeof lotConsumptions.$inferSelect;

export type Import = typeof imports.$inferSelect;

export type ImportRow = typeof importRows.$inferSelect;
