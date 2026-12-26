import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { assets } from './accounting';
import { users } from './auth';

export const watchlistGroups = pgTable(
  'watchlist_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('watchlist_groups_user_name_unique').on(table.userId, table.name),
    index('watchlist_groups_user_sort_idx').on(table.userId, table.sortOrder),
    uniqueIndex('watchlist_groups_user_default_unique')
      .on(table.userId)
      .where(sql`${table.isDefault} = true`),
  ],
);

export const watchlist = pgTable(
  'watchlist',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id').references(() => watchlistGroups.id, { onDelete: 'set null' }),
    thesis: text('thesis'),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    twitterUrl: text('twitter_url'),
    websiteUrl: text('website_url'),
    telegramUrl: text('telegram_url'),
    discordUrl: text('discord_url'),
    bscContractAddress: text('bsc_contract_address'),
    ethereumContractAddress: text('ethereum_contract_address'),
    investors: text('investors')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    priority: integer('priority').notNull().default(0),
    swapEnabled: boolean('swap_enabled').notNull().default(false),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('watchlist_user_asset_unique').on(table.userId, table.assetId),
    index('watchlist_user_priority_idx').on(table.userId, table.priority),
    index('watchlist_user_archived_idx').on(table.userId, table.archivedAt),
    index('watchlist_user_group_idx').on(table.userId, table.groupId),
  ],
);

export const watchlistGroupItems = pgTable(
  'watchlist_group_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    watchlistId: uuid('watchlist_id')
      .notNull()
      .references(() => watchlist.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => watchlistGroups.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('watchlist_group_items_watchlist_group_unique').on(
      table.watchlistId,
      table.groupId,
    ),
    index('watchlist_group_items_user_group_idx').on(table.userId, table.groupId),
    index('watchlist_group_items_watchlist_idx').on(table.watchlistId),
  ],
);

export const tokenSettings = pgTable('token_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  buyGroupId: uuid('buy_group_id').references(() => watchlistGroups.id, {
    onDelete: 'set null',
  }),
  robotGroupId: uuid('robot_group_id').references(() => watchlistGroups.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type WatchlistEntry = typeof watchlist.$inferSelect;
