import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';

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
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('files_user_updated_idx').on(table.userId, table.updatedAt),
    index('files_user_created_idx').on(table.userId, table.createdAt),
    check('files_size_bytes_limit', sql`${table.sizeBytes} > 0 and ${table.sizeBytes} <= 10485760`),
    check(
      'files_source_kind',
      sql`${table.sourceKind} in ('upload', 'note', 'task', 'sandbox_report', 'export')`,
    ),
  ],
);

export type FileRecord = typeof files.$inferSelect;
