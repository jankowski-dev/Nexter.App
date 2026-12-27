import { describe, expect, it } from 'vitest';
import {
  healthCatalogSchema,
  healthHabitCreateRequestSchema,
  healthHabitSchema,
  healthHabitUpdateRequestSchema,
  healthMeasurementUpsertRequestSchema,
  healthProfileUpdateRequestSchema,
  healthStatusSchema,
  healthWorkoutDaySchema,
  healthWorkoutPresetRequestSchema,
} from './health-data';

describe('health data contracts', () => {
  it('requires owner-local today and timezone on the status contract', () => {
    expect(
      healthStatusSchema.parse({
        enabled: true,
        version: 'health-v1',
        today: '2026-12-25',
        timezone: 'Europe/Minsk',
      }),
    ).toEqual({
      enabled: true,
      version: 'health-v1',
      today: '2026-12-25',
      timezone: 'Europe/Minsk',
    });
    expect(healthStatusSchema.safeParse({ enabled: true, version: 'health-v1' }).success).toBe(
      false,
    );
    expect(
      healthStatusSchema.safeParse({
        enabled: true,
        version: 'health-v1',
        today: '2026-12-25T00:00:00.000Z',
        timezone: 'Europe/Minsk',
      }).success,
    ).toBe(false);
  });

  it('validates a health habit with daily or weekday schedule and logs', () => {
    const base = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Без сахара',
      icon: 'sugar',
      color: 'rose',
      schedule: 'daily',
      startDate: '2026-11-01',
      note: '',
      archivedAt: null,
      logs: ['2026-12-19', '2026-12-20'],
      createdAt: '2026-11-01T08:00:00.000Z',
      updatedAt: '2026-11-01T08:00:00.000Z',
    } as const;

    expect(healthHabitSchema.parse(base).logs).toEqual(['2026-12-19', '2026-12-20']);
    expect(healthHabitSchema.parse({ ...base, schedule: ['mon', 'wed'] }).schedule).toEqual([
      'mon',
      'wed',
    ]);
    expect(healthHabitSchema.safeParse({ ...base, icon: 'unknown' }).success).toBe(false);
    expect(healthHabitSchema.safeParse({ ...base, schedule: [] }).success).toBe(false);
  });

  it('applies habit defaults and rejects empty updates', () => {
    const parsed = healthHabitCreateRequestSchema.parse({
      name: '  Вода 2 литра  ',
      startDate: '2026-12-20',
    });
    expect(parsed).toMatchObject({
      name: 'Вода 2 литра',
      icon: 'walk',
      color: 'mint',
      schedule: 'daily',
    });
    expect(healthHabitUpdateRequestSchema.safeParse({}).success).toBe(false);
    expect(healthHabitUpdateRequestSchema.safeParse({ archived: true }).success).toBe(true);
  });

  it('validates measurement ranges and optional fields', () => {
    expect(healthMeasurementUpsertRequestSchema.parse({ weightKg: 82.6 }).weightKg).toBe(82.6);
    expect(healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 10 }).success).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, sleepHours: 25 }).success,
    ).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, waistCm: 90, note: null })
        .success,
    ).toBe(true);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, armCm: 0 }).success,
    ).toBe(false);
  });

  it('validates profile updates, workouts, and catalog shapes', () => {
    expect(healthProfileUpdateRequestSchema.safeParse({}).success).toBe(false);
    expect(
      healthProfileUpdateRequestSchema.parse({ kcal: 2300, startWeightKg: null }),
    ).toMatchObject({ kcal: 2300, startWeightKg: null });

    expect(
      healthWorkoutDaySchema.parse({
        date: '2026-12-20',
        presetId: null,
        isRest: true,
        isLight: false,
        status: 'planned',
        itemsDone: {},
      }).isRest,
    ).toBe(true);
    expect(healthWorkoutPresetRequestSchema.parse({ presetId: 'workout-06' })).toEqual({
      presetId: 'workout-06',
    });

    const catalog = {
      mealSlots: [{ id: 'breakfast', label: 'Завтрак' }],
      recipes: [
        {
          id: 'recipe-001',
          title: 'Омлет',
          slot: 'breakfast',
          kcal: 262,
          proteinG: 19,
          fatG: 18,
          carbsG: 6,
          timeMin: 10,
          tags: [],
          ingredients: [{ name: 'Яйца', qty: '3 шт.' }],
          steps: ['Взбить яйца.'],
        },
      ],
      workoutPresets: [
        {
          id: 'workout-06',
          title: 'Растяжка',
          focus: 'mobility',
          focusLabel: 'Мобильность',
          durationMin: 20,
          kcal: 95,
          level: 'beginner',
          levelLabel: 'Новичок',
          equipment: ['Коврик'],
          description: '',
          items: [],
          tips: [],
        },
      ],
      weeklyPattern: [{ weekday: 0, focus: 'rest' }],
      habitIcons: ['walk'],
      habitColors: ['mint'],
      weekdayKeys: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    };
    expect(healthCatalogSchema.parse(catalog).recipes).toHaveLength(1);
  });

  it('rejects values the database would round to a coarser decimal scale', () => {
    // Profile sleepHours is stored with 1 decimal place; weights/goal with 2.
    expect(healthProfileUpdateRequestSchema.safeParse({ sleepHours: 7.25 }).success).toBe(false);
    expect(healthProfileUpdateRequestSchema.safeParse({ sleepHours: 7.1 }).success).toBe(true);
    expect(healthProfileUpdateRequestSchema.safeParse({ weightGoalKg: 82.125 }).success).toBe(
      false,
    );
    expect(healthProfileUpdateRequestSchema.safeParse({ weightGoalKg: 82.15 }).success).toBe(true);
    expect(healthProfileUpdateRequestSchema.safeParse({ startWeightKg: 88.123 }).success).toBe(
      false,
    );
    expect(healthProfileUpdateRequestSchema.safeParse({ startWeightKg: null }).success).toBe(true);

    // Measurements are stored with 2 decimal places across all numeric fields.
    expect(healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.125 }).success).toBe(
      false,
    );
    expect(healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.12 }).success).toBe(true);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, sleepHours: 7.125 }).success,
    ).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, waistCm: 90.123 }).success,
    ).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, chestCm: 100.005 }).success,
    ).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, hipsCm: 95.555 }).success,
    ).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({ weightKg: 82.6, armCm: 32.345 }).success,
    ).toBe(false);
    expect(
      healthMeasurementUpsertRequestSchema.safeParse({
        weightKg: 82.6,
        sleepHours: 7.15,
        waistCm: 90.05,
        note: null,
      }).success,
    ).toBe(true);
  });
});
