import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';

export const fileFolders = pgTable(
  'file_folders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    parentId: uuid('parent_id').references((): AnyPgColumn => fileFolders.id, {
      onDelete: 'set null',
    }),
    favorite: boolean('favorite').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('file_folders_user_parent_idx').on(table.userId, table.parentId),
    // drizzle-orm 0.45.4 has no nullsNotDistinct() builder for expression indexes.
    // Migration 0068 adds `NULLS NOT DISTINCT` to this unique index manually; do not
    // regenerate/recreate it without preserving that clause (covered by DB tests).
    uniqueIndex('file_folders_unique_name').on(
      table.userId,
      table.parentId,
      sql`lower(${table.name})`,
    ),
    check('file_folders_name_len', sql`char_length(${table.name}) between 1 and 120`),
    check(
      'file_folders_not_self_parent',
      sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`,
    ),
  ],
);

export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    dataUrl: text('data_url').notNull(),
    sourceKind: text('source_kind').notNull().default('upload'),
    sourceId: text('source_id'),
    folderId: uuid('folder_id').references(() => fileFolders.id, { onDelete: 'set null' }),
    favorite: boolean('favorite').notNull().default(false),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('files_user_updated_idx').on(table.userId, table.updatedAt),
    index('files_user_created_idx').on(table.userId, table.createdAt),
    index('files_user_folder_updated_idx').on(table.userId, table.folderId, table.updatedAt),
    index('files_user_deleted_idx').on(table.userId, table.deletedAt),
    check('files_size_bytes_limit', sql`${table.sizeBytes} > 0 and ${table.sizeBytes} <= 10485760`),
    check(
      'files_source_kind',
      sql`${table.sourceKind} in ('upload', 'note', 'task', 'sandbox_report', 'export')`,
    ),
  ],
);

export type FileFolderRecord = typeof fileFolders.$inferSelect;
export type NewFileFolderRecord = typeof fileFolders.$inferInsert;
export type FileRecord = typeof files.$inferSelect;
