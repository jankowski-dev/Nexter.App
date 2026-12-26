import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';

export const vaultConfigs = pgTable(
  'vault_configs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    salt: text('salt').notNull(),
    iterations: integer('iterations').notNull().default(600_000),
    wrappedKey: text('wrapped_key').notNull(),
    wrappedKeyIv: text('wrapped_key_iv').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('vault_configs_user_unique').on(table.userId)],
);

export const vaultItems = pgTable(
  'vault_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ciphertext: text('ciphertext').notNull(),
    iv: text('iv').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('vault_items_user_updated_idx').on(table.userId, table.updatedAt),
    index('vault_items_user_archived_idx').on(table.userId, table.archivedAt),
  ],
);

export type VaultConfig = typeof vaultConfigs.$inferSelect;

export type VaultItem = typeof vaultItems.$inferSelect;
