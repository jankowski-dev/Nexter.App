import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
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

export type TaskStatus = 'open' | 'done' | 'cancelled';

export type TaskRecurrence = 'daily' | 'weekly' | 'monthly';

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status').$type<TaskStatus>().notNull().default('open'),
    priority: integer('priority').notNull().default(0),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    dueAt: timestamp('due_at', { withTimezone: true }),
    dueHasTime: boolean('due_has_time').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    relatedAssetId: uuid('related_asset_id').references(() => assets.id, { onDelete: 'set null' }),
    seriesId: uuid('series_id'),
    recurrence: text('recurrence').$type<TaskRecurrence>(),
    recurrenceEndsAt: timestamp('recurrence_ends_at', { withTimezone: true }),
    occurrenceIndex: integer('occurrence_index').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tasks_user_status_idx').on(table.userId, table.status),
    index('tasks_user_due_idx').on(table.userId, table.dueAt),
    index('tasks_user_archived_idx').on(table.userId, table.archivedAt),
    index('tasks_user_series_idx').on(table.userId, table.seriesId),
  ],
);

export const taskImages = pgTable(
  'task_images',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    dataUrl: text('data_url').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('task_images_user_task_idx').on(table.userId, table.taskId, table.createdAt)],
);

export const habits = pgTable(
  'habits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    startedOn: date('started_on').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    icon: text('icon').notNull().default('walk'),
    color: text('color').notNull().default('mint'),
    scheduleMode: text('schedule_mode').notNull().default('daily'),
    scheduleDays: text('schedule_days')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('habits_user_name_unique')
      .on(table.userId, table.name)
      .where(sql`${table.archivedAt} is null`),
    index('habits_user_archived_idx').on(table.userId, table.archivedAt),
    check('habits_icon_length', sql`char_length(${table.icon}) between 1 and 40`),
    check(
      'habits_color',
      sql`${table.color} in ('mint', 'ice', 'lavender', 'rose', 'amber', 'cobalt')`,
    ),
    check('habits_schedule_mode', sql`${table.scheduleMode} in ('daily', 'weekdays')`),
    check(
      'habits_schedule_days',
      sql`${table.scheduleMode} = 'daily' or (cardinality(${table.scheduleDays}) > 0 and ${table.scheduleDays} <@ ARRAY['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']::text[])`,
    ),
  ],
);

export type TaskRecord = typeof tasks.$inferSelect;

export type HabitRecord = typeof habits.$inferSelect;
