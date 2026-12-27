import { z } from 'zod';

export const HEALTH_HABIT_ICONS = [
  'water',
  'stretch',
  'book',
  'sugar',
  'sleep',
  'walk',
  'phoneOff',
  'meditation',
  'run',
] as const;
export const HEALTH_HABIT_COLORS = ['mint', 'ice', 'lavender', 'rose', 'amber', 'cobalt'] as const;
export const HEALTH_WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const HEALTH_MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const HEALTH_MEAL_STATUSES = ['planned', 'done', 'skipped'] as const;
export const HEALTH_WORKOUT_STATUSES = ['planned', 'done', 'skipped'] as const;
export const HEALTH_WORKOUT_FOCUSES = [
  'strength',
  'cardio',
  'mobility',
  'core',
  'fullbody',
  'rest',
] as const;
export const HEALTH_WORKOUT_LEVELS = ['beginner', 'medium', 'advanced'] as const;
export const HEALTH_PERIODS = ['7d', '30d', '90d', 'year', 'all'] as const;
export const HEALTH_MEASUREMENT_CIRCUMFERENCE_KEYS = [
  'waistCm',
  'chestCm',
  'hipsCm',
  'armCm',
] as const;

export const HEALTH_PROFILE_DEFAULTS = {
  kcal: 2300,
  proteinG: 160,
  fatG: 75,
  carbsG: 240,
  sleepHours: 7.5,
  weightGoalKg: 82,
  waterMl: 2000,
} as const;

const isoDateSchema = z.iso.date();
const isoDateTimeSchema = z.iso.datetime();
const finiteNumberSchema = z.number().finite();

export const healthHabitIconSchema = z.enum(HEALTH_HABIT_ICONS);
export const healthHabitColorSchema = z.enum(HEALTH_HABIT_COLORS);
export const healthWeekdayKeySchema = z.enum(HEALTH_WEEKDAY_KEYS);
export const healthMealSlotSchema = z.enum(HEALTH_MEAL_SLOTS);
export const healthMealStatusSchema = z.enum(HEALTH_MEAL_STATUSES);
export const healthWorkoutStatusSchema = z.enum(HEALTH_WORKOUT_STATUSES);
export const healthWorkoutFocusSchema = z.enum(HEALTH_WORKOUT_FOCUSES);
export const healthWorkoutLevelSchema = z.enum(HEALTH_WORKOUT_LEVELS);
export const healthPeriodSchema = z.enum(HEALTH_PERIODS);

/* ── Status & catalog ─────────────────────────────────────────────── */

export const healthStatusSchema = z.object({
  enabled: z.boolean(),
  version: z.string().min(1),
  today: isoDateSchema,
  timezone: z.string().min(1),
});

export const healthMealSlotInfoSchema = z.object({
  id: healthMealSlotSchema,
  label: z.string().min(1),
});

export const healthRecipeIngredientSchema = z.object({
  name: z.string().min(1),
  qty: z.string().min(1),
});

export const healthRecipeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  slot: healthMealSlotSchema,
  kcal: finiteNumberSchema.nonnegative(),
  proteinG: finiteNumberSchema.nonnegative(),
  fatG: finiteNumberSchema.nonnegative(),
  carbsG: finiteNumberSchema.nonnegative(),
  timeMin: finiteNumberSchema.nonnegative(),
  tags: z.array(z.string()),
  ingredients: z.array(healthRecipeIngredientSchema),
  steps: z.array(z.string()),
});

export const healthWorkoutItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  sets: finiteNumberSchema.nonnegative(),
  reps: z.string().min(1),
  unit: z.enum(['reps', 'sec', 'min']),
  note: z.string().optional(),
});

export const healthWorkoutPresetSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  focus: healthWorkoutFocusSchema,
  focusLabel: z.string().min(1),
  durationMin: finiteNumberSchema.nonnegative(),
  kcal: finiteNumberSchema.nonnegative(),
  level: healthWorkoutLevelSchema,
  levelLabel: z.string().min(1),
  equipment: z.array(z.string()),
  description: z.string(),
  items: z.array(healthWorkoutItemSchema),
  tips: z.array(z.string()),
});

export const healthWeeklyPatternEntrySchema = z.object({
  /** 0 = Sunday, 1 = Monday … 6 = Saturday (JS/Postgres DOW). */
  weekday: z.number().int().min(0).max(6),
  focus: healthWorkoutFocusSchema,
});

export const healthCatalogSchema = z.object({
  mealSlots: z.array(healthMealSlotInfoSchema),
  recipes: z.array(healthRecipeSchema),
  workoutPresets: z.array(healthWorkoutPresetSchema),
  weeklyPattern: z.array(healthWeeklyPatternEntrySchema),
  habitIcons: z.array(healthHabitIconSchema),
  habitColors: z.array(healthHabitColorSchema),
  weekdayKeys: z.array(healthWeekdayKeySchema),
});

/* ── Profile / targets ─────────────────────────────────────────────── */

export const healthProfileSchema = z.object({
  kcal: z.number().int().min(500).max(20_000),
  proteinG: z.number().int().min(0).max(1000),
  fatG: z.number().int().min(0).max(1000),
  carbsG: z.number().int().min(0).max(1000),
  sleepHours: finiteNumberSchema.min(0).max(24).multipleOf(0.1),
  weightGoalKg: finiteNumberSchema.min(20).max(400).multipleOf(0.01),
  startWeightKg: finiteNumberSchema.min(20).max(400).multipleOf(0.01).nullable(),
  waterMl: z.number().int().min(0).max(20_000),
  updatedAt: isoDateTimeSchema,
});

export const healthProfileUpdateRequestSchema = z
  .object({
    kcal: z.number().int().min(500).max(20_000).optional(),
    proteinG: z.number().int().min(0).max(1000).optional(),
    fatG: z.number().int().min(0).max(1000).optional(),
    carbsG: z.number().int().min(0).max(1000).optional(),
    sleepHours: finiteNumberSchema.min(0).max(24).multipleOf(0.1).optional(),
    weightGoalKg: finiteNumberSchema.min(20).max(400).multipleOf(0.01).optional(),
    startWeightKg: finiteNumberSchema.min(20).max(400).multipleOf(0.01).nullable().optional(),
    waterMl: z.number().int().min(0).max(20_000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

/* ── Habits ────────────────────────────────────────────────────────── */

export const healthHabitScheduleSchema = z.union([
  z.literal('daily'),
  z.array(healthWeekdayKeySchema).min(1).max(7),
]);

export const healthHabitSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  icon: healthHabitIconSchema,
  color: healthHabitColorSchema,
  schedule: healthHabitScheduleSchema,
  startDate: isoDateSchema,
  note: z.string(),
  archivedAt: isoDateTimeSchema.nullable(),
  /** Sorted ISO dates with a completed check-in. */
  logs: z.array(isoDateSchema),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const healthHabitsResponseSchema = z.object({ data: z.array(healthHabitSchema) });

export const healthHabitListQuerySchema = z.object({
  includeArchived: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .default(false),
});

export const healthHabitCreateRequestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  icon: healthHabitIconSchema.default('walk'),
  color: healthHabitColorSchema.default('mint'),
  schedule: healthHabitScheduleSchema.default('daily'),
  startDate: isoDateSchema,
  note: z.string().trim().max(2000).nullable().optional(),
});

export const healthHabitUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    icon: healthHabitIconSchema.optional(),
    color: healthHabitColorSchema.optional(),
    schedule: healthHabitScheduleSchema.optional(),
    startDate: isoDateSchema.optional(),
    note: z.string().trim().max(2000).nullable().optional(),
    archived: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export const healthHabitLogSetRequestSchema = z.object({ done: z.boolean() });

/* ── Measurements ──────────────────────────────────────────────────── */

export const healthMeasurementSchema = z.object({
  date: isoDateSchema,
  weightKg: finiteNumberSchema.multipleOf(0.01),
  sleepHours: finiteNumberSchema.multipleOf(0.01).nullable(),
  waistCm: finiteNumberSchema.multipleOf(0.01).nullable(),
  chestCm: finiteNumberSchema.multipleOf(0.01).nullable(),
  hipsCm: finiteNumberSchema.multipleOf(0.01).nullable(),
  armCm: finiteNumberSchema.multipleOf(0.01).nullable(),
  note: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const healthMeasurementsResponseSchema = z.object({
  data: z.array(healthMeasurementSchema),
});

export const healthMeasurementListQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'from must be before or equal to to',
  });

export const healthMeasurementUpsertRequestSchema = z.object({
  weightKg: finiteNumberSchema.min(20).max(400).multipleOf(0.01),
  sleepHours: finiteNumberSchema.min(0).max(24).multipleOf(0.01).nullable().optional(),
  waistCm: finiteNumberSchema.gt(0).max(300).multipleOf(0.01).nullable().optional(),
  chestCm: finiteNumberSchema.gt(0).max(300).multipleOf(0.01).nullable().optional(),
  hipsCm: finiteNumberSchema.gt(0).max(300).multipleOf(0.01).nullable().optional(),
  armCm: finiteNumberSchema.gt(0).max(300).multipleOf(0.01).nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
});

export const healthMeasurementUpdateRequestSchema = healthMeasurementUpsertRequestSchema.extend({
  date: isoDateSchema.optional(),
});

/* ── Nutrition plan ────────────────────────────────────────────────── */

export const healthMealPlanEntrySchema = z.object({
  slot: healthMealSlotSchema,
  recipeId: z.string().min(1),
  status: healthMealStatusSchema,
});

export const healthMealPlanDaySchema = z.object({
  date: isoDateSchema,
  entries: z.array(healthMealPlanEntrySchema),
});

export const healthMealSlotPatchRequestSchema = z
  .object({
    recipeId: z.string().min(1).max(64).optional(),
    status: healthMealStatusSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

/* ── Workouts ──────────────────────────────────────────────────────── */

export const healthWorkoutDaySchema = z.object({
  date: isoDateSchema,
  presetId: z.string().min(1).nullable(),
  isRest: z.boolean(),
  isLight: z.boolean(),
  status: healthWorkoutStatusSchema,
  itemsDone: z.record(z.string(), z.boolean()),
});

export const healthWorkoutDaysResponseSchema = z.object({ data: z.array(healthWorkoutDaySchema) });

export const healthWorkoutDaysQuerySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
  })
  .refine((value) => value.from <= value.to, { message: 'from must be before or equal to to' });

export const healthWorkoutPresetRequestSchema = z.object({
  presetId: z.string().min(1).max(64),
  light: z.boolean().optional(),
});

export const healthWorkoutStatusRequestSchema = z.object({
  status: healthWorkoutStatusSchema,
});

export const healthWorkoutItemToggleRequestSchema = z.object({
  done: z.boolean(),
});

/* ── Statistics ────────────────────────────────────────────────────── */

export const healthWeightPointSchema = z.object({
  date: isoDateSchema,
  weightKg: finiteNumberSchema,
});

export const healthSleepPointSchema = z.object({
  date: isoDateSchema,
  hours: finiteNumberSchema,
});

export const healthCircumferenceStatSchema = z.object({
  key: z.enum(HEALTH_MEASUREMENT_CIRCUMFERENCE_KEYS),
  label: z.string(),
  current: finiteNumberSchema.nullable(),
  delta: finiteNumberSchema.nullable(),
});

export const healthStatisticsSchema = z.object({
  period: healthPeriodSchema,
  range: z.object({
    start: isoDateSchema,
    end: isoDateSchema,
    dataStart: isoDateSchema.nullable(),
    truncated: z.boolean(),
  }),
  weight: z.object({
    current: finiteNumberSchema.nullable(),
    start: finiteNumberSchema.nullable(),
    delta: finiteNumberSchema.nullable(),
    goal: finiteNumberSchema,
    progress: finiteNumberSchema,
    toGoal: finiteNumberSchema.nullable(),
    series: z.array(healthWeightPointSchema),
  }),
  sleep: z.object({
    avg: finiteNumberSchema.nullable(),
    goal: finiteNumberSchema,
    series: z.array(healthSleepPointSchema),
  }),
  circumferences: z.array(healthCircumferenceStatSchema),
  workouts: z.object({
    done: z.number().int().nonnegative(),
    planned: z.number().int().nonnegative(),
    pct: z.number().int().nonnegative(),
    minutes: finiteNumberSchema.nonnegative(),
    kcal: finiteNumberSchema.nonnegative(),
  }),
  habits: z.object({
    adherence: z.number().int().nonnegative(),
    bestStreak: z.number().int().nonnegative(),
    count: z.number().int().nonnegative(),
  }),
  nutrition: z.object({
    avgKcal: z.number().int().nonnegative(),
    avgProtein: z.number().int().nonnegative(),
    targetKcal: finiteNumberSchema.nonnegative(),
    targetProtein: finiteNumberSchema.nonnegative(),
    planDays: z.number().int().nonnegative(),
    consumedDays: z.number().int().nonnegative(),
  }),
});

export const healthStatisticsQuerySchema = z.object({
  period: healthPeriodSchema.default('30d'),
});

/* ── Types ─────────────────────────────────────────────────────────── */

export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type HealthMealSlot = z.infer<typeof healthMealSlotSchema>;
export type HealthMealSlotInfo = z.infer<typeof healthMealSlotInfoSchema>;
export type HealthRecipeIngredient = z.infer<typeof healthRecipeIngredientSchema>;
export type HealthRecipe = z.infer<typeof healthRecipeSchema>;
export type HealthWorkoutItem = z.infer<typeof healthWorkoutItemSchema>;
export type HealthWorkoutPreset = z.infer<typeof healthWorkoutPresetSchema>;
export type HealthWeeklyPatternEntry = z.infer<typeof healthWeeklyPatternEntrySchema>;
export type HealthCatalog = z.infer<typeof healthCatalogSchema>;
export type HealthProfile = z.infer<typeof healthProfileSchema>;
export type HealthProfileUpdateRequest = z.infer<typeof healthProfileUpdateRequestSchema>;
export type HealthHabitIcon = z.infer<typeof healthHabitIconSchema>;
export type HealthHabitColor = z.infer<typeof healthHabitColorSchema>;
export type HealthWeekdayKey = z.infer<typeof healthWeekdayKeySchema>;
export type HealthHabitSchedule = z.infer<typeof healthHabitScheduleSchema>;
export type HealthHabit = z.infer<typeof healthHabitSchema>;
export type HealthHabitsResponse = z.infer<typeof healthHabitsResponseSchema>;
export type HealthHabitListQuery = z.infer<typeof healthHabitListQuerySchema>;
export type HealthHabitCreateRequest = z.infer<typeof healthHabitCreateRequestSchema>;
export type HealthHabitUpdateRequest = z.infer<typeof healthHabitUpdateRequestSchema>;
export type HealthHabitLogSetRequest = z.infer<typeof healthHabitLogSetRequestSchema>;
export type HealthMeasurement = z.infer<typeof healthMeasurementSchema>;
export type HealthMeasurementsResponse = z.infer<typeof healthMeasurementsResponseSchema>;
export type HealthMeasurementListQuery = z.infer<typeof healthMeasurementListQuerySchema>;
export type HealthMeasurementUpsertRequest = z.infer<typeof healthMeasurementUpsertRequestSchema>;
export type HealthMeasurementUpdateRequest = z.infer<typeof healthMeasurementUpdateRequestSchema>;
export type HealthMealStatus = z.infer<typeof healthMealStatusSchema>;
export type HealthMealPlanEntry = z.infer<typeof healthMealPlanEntrySchema>;
export type HealthMealPlanDay = z.infer<typeof healthMealPlanDaySchema>;
export type HealthMealSlotPatchRequest = z.infer<typeof healthMealSlotPatchRequestSchema>;
export type HealthWorkoutStatus = z.infer<typeof healthWorkoutStatusSchema>;
export type HealthWorkoutFocus = z.infer<typeof healthWorkoutFocusSchema>;
export type HealthWorkoutLevel = z.infer<typeof healthWorkoutLevelSchema>;
export type HealthWorkoutDay = z.infer<typeof healthWorkoutDaySchema>;
export type HealthWorkoutDaysResponse = z.infer<typeof healthWorkoutDaysResponseSchema>;
export type HealthWorkoutDaysQuery = z.infer<typeof healthWorkoutDaysQuerySchema>;
export type HealthWorkoutPresetRequest = z.infer<typeof healthWorkoutPresetRequestSchema>;
export type HealthWorkoutStatusRequest = z.infer<typeof healthWorkoutStatusRequestSchema>;
export type HealthWorkoutItemToggleRequest = z.infer<typeof healthWorkoutItemToggleRequestSchema>;
export type HealthPeriod = z.infer<typeof healthPeriodSchema>;
export type HealthWeightPoint = z.infer<typeof healthWeightPointSchema>;
export type HealthSleepPoint = z.infer<typeof healthSleepPointSchema>;
export type HealthCircumferenceStat = z.infer<typeof healthCircumferenceStatSchema>;
export type HealthStatistics = z.infer<typeof healthStatisticsSchema>;
export type HealthStatisticsQuery = z.infer<typeof healthStatisticsQuerySchema>;
