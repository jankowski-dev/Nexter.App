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
import { assets, tradeGroups } from './accounting';
import { users } from './auth';

export const notes = pgTable(
  'notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    pinned: boolean('pinned').notNull().default(false),
    relatedAssetId: uuid('related_asset_id').references(() => assets.id, { onDelete: 'set null' }),
    relatedTradeGroupId: uuid('related_trade_group_id').references(() => tradeGroups.id, {
      onDelete: 'set null',
    }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('notes_user_updated_idx').on(table.userId, table.updatedAt),
    index('notes_user_archived_idx').on(table.userId, table.archivedAt),
    index('notes_user_pinned_idx').on(table.userId, table.pinned),
  ],
);

export const noteImages = pgTable(
  'note_images',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    noteId: uuid('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    dataUrl: text('data_url').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('note_images_user_note_idx').on(table.userId, table.noteId, table.createdAt)],
);

export const noteAudio = pgTable(
  'note_audio',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    noteId: uuid('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    dataUrl: text('data_url').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('note_audio_user_note_idx').on(table.userId, table.noteId, table.createdAt)],
);

export const audioNotes = pgTable(
  'audio_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    viberMessageId: text('viber_message_id').notNull(),
    status: text('status').notNull().default('received'),
    audioMime: text('audio_mime').notNull(),
    audioName: text('audio_name').notNull().default(''),
    audioSize: integer('audio_size').notNull().default(0),
    durationSeconds: integer('duration_seconds'),
    title: text('title'),
    transcript: text('transcript'),
    summary: text('summary'),
    noteId: uuid('note_id').references(() => notes.id, { onDelete: 'set null' }),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('audio_notes_viber_message_unique').on(table.viberMessageId),
    index('audio_notes_user_time_idx').on(table.userId, table.createdAt),
    index('audio_notes_status_time_idx').on(table.status, table.createdAt),
  ],
);

export type NoteRecord = typeof notes.$inferSelect;

export type NoteImageRecord = typeof noteImages.$inferSelect;

export type NoteAudioRecord = typeof noteAudio.$inferSelect;

export type AudioNoteRecord = typeof audioNotes.$inferSelect;
