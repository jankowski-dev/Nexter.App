import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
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
import { users } from './auth';
import { habits } from './tasks';

export const healthProfiles = pgTable(
  'health_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    kcal: integer('kcal').notNull().default(2300),
    proteinG: integer('protein_g').notNull().default(160),
    fatG: integer('fat_g').notNull().default(75),
    carbsG: integer('carbs_g').notNull().default(240),
    sleepHours: numeric('sleep_hours', { precision: 3, scale: 1 }).notNull().default('7.5'),
    weightGoalKg: numeric('weight_goal_kg', { precision: 5, scale: 2 }).notNull().default('82'),
    startWeightKg: numeric('start_weight_kg', { precision: 5, scale: 2 }),
    waterMl: integer('water_ml').notNull().default(2000),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('health_profiles_kcal_range', sql`${table.kcal} between 500 and 20000`),
    check('health_profiles_protein_range', sql`${table.proteinG} between 0 and 1000`),
    check('health_profiles_fat_range', sql`${table.fatG} between 0 and 1000`),
    check('health_profiles_carbs_range', sql`${table.carbsG} between 0 and 1000`),
    check('health_profiles_sleep_range', sql`${table.sleepHours} between 0 and 24`),
    check('health_profiles_weight_goal_range', sql`${table.weightGoalKg} between 20 and 400`),
    check(
      'health_profiles_start_weight_range',
      sql`${table.startWeightKg} is null or (${table.startWeightKg} between 20 and 400)`,
    ),
    check('health_profiles_water_range', sql`${table.waterMl} between 0 and 20000`),
  ],
);

export const healthMeasurements = pgTable(
  'health_measurements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    measuredOn: date('measured_on').notNull(),
    weightKg: numeric('weight_kg', { precision: 5, scale: 2 }).notNull(),
    sleepHours: numeric('sleep_hours', { precision: 4, scale: 2 }),
    waistCm: numeric('waist_cm', { precision: 5, scale: 2 }),
    chestCm: numeric('chest_cm', { precision: 5, scale: 2 }),
    hipsCm: numeric('hips_cm', { precision: 5, scale: 2 }),
    armCm: numeric('arm_cm', { precision: 5, scale: 2 }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('health_measurements_user_date_unique').on(table.userId, table.measuredOn),
    index('health_measurements_user_date_idx').on(table.userId, table.measuredOn),
    check('health_measurements_weight_range', sql`${table.weightKg} between 20 and 400`),
    check(
      'health_measurements_sleep_range',
      sql`${table.sleepHours} is null or (${table.sleepHours} between 0 and 24)`,
    ),
    check(
      'health_measurements_waist_range',
      sql`${table.waistCm} is null or (${table.waistCm} > 0 and ${table.waistCm} <= 300)`,
    ),
    check(
      'health_measurements_chest_range',
      sql`${table.chestCm} is null or (${table.chestCm} > 0 and ${table.chestCm} <= 300)`,
    ),
    check(
      'health_measurements_hips_range',
      sql`${table.hipsCm} is null or (${table.hipsCm} > 0 and ${table.hipsCm} <= 300)`,
    ),
    check(
      'health_measurements_arm_range',
      sql`${table.armCm} is null or (${table.armCm} > 0 and ${table.armCm} <= 300)`,
    ),
  ],
);

export const healthHabitLogs = pgTable(
  'health_habit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    habitId: uuid('habit_id')
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    logDate: date('log_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('health_habit_logs_habit_date_unique').on(table.habitId, table.logDate),
    index('health_habit_logs_user_date_idx').on(table.userId, table.logDate),
  ],
);

export const healthMealPlanEntries = pgTable(
  'health_meal_plan_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    planDate: date('plan_date').notNull(),
    slot: text('slot').notNull(),
    recipeId: text('recipe_id').notNull(),
    status: text('status').notNull().default('planned'),
    daySalt: integer('day_salt').notNull().default(0),
    slotSalt: integer('slot_salt').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('health_meal_plan_entries_user_date_slot_unique').on(
      table.userId,
      table.planDate,
      table.slot,
    ),
    index('health_meal_plan_entries_user_date_idx').on(table.userId, table.planDate),
    check(
      'health_meal_plan_entries_slot_check',
      sql`${table.slot} in ('breakfast', 'lunch', 'dinner', 'snack')`,
    ),
    check(
      'health_meal_plan_entries_status_check',
      sql`${table.status} in ('planned', 'done', 'skipped')`,
    ),
    check(
      'health_meal_plan_entries_salt_check',
      sql`${table.daySalt} >= 0 and ${table.slotSalt} >= 0`,
    ),
  ],
);

export const healthWorkoutDays = pgTable(
  'health_workout_days',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workoutDate: date('workout_date').notNull(),
    presetId: text('preset_id').notNull(),
    status: text('status').notNull().default('planned'),
    isLight: boolean('is_light').notNull().default(false),
    itemsDone: jsonb('items_done').$type<Record<string, boolean>>().notNull().default({}),
    salt: integer('salt').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('health_workout_days_user_date_unique').on(table.userId, table.workoutDate),
    check(
      'health_workout_days_status_check',
      sql`${table.status} in ('planned', 'done', 'skipped')`,
    ),
    check('health_workout_days_salt_check', sql`${table.salt} >= 0`),
    check('health_workout_days_items_check', sql`jsonb_typeof(${table.itemsDone}) = 'object'`),
  ],
);

export type HealthProfileRecord = typeof healthProfiles.$inferSelect;
export type HealthMeasurementRecord = typeof healthMeasurements.$inferSelect;
export type HealthHabitLogRecord = typeof healthHabitLogs.$inferSelect;
export type HealthMealPlanEntryRecord = typeof healthMealPlanEntries.$inferSelect;
export type HealthWorkoutDayRecord = typeof healthWorkoutDays.$inferSelect;
