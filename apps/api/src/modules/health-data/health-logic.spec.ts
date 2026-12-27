import { describe, expect, it } from 'vitest';
import { healthCatalogSchema } from '@nexter/contracts';
import type { Database } from '@nexter/db';
import {
  HEALTH_MEAL_SLOTS,
  HEALTH_RECIPES,
  HEALTH_WEEKLY_PATTERN,
  HEALTH_WORKOUT_PRESETS,
} from './health-content';
import { addDays, dayList, isoDateInTimeZone, resolveOwnerToday } from './health-date';
import { adherenceFor, bestStreak, currentStreak, scheduledOn } from './health-habits.logic';
import { makeDefaultDay, pickRecipe, type MealPlanByDate } from './health-nutrition.logic';
import {
  computeHealthStatistics,
  statisticsQueryBounds,
  statisticsWindowStart,
} from './health-statistics.logic';
import {
  allItemsDone,
  lightPreset,
  patternFocusFor,
  rerollWorkout,
  resolveWorkoutDay,
  type WorkoutStoredRow,
} from './health-workout.logic';

describe('health static catalog', () => {
  it('has 50 recipes, 14 presets, 4 meal slots and valid schema', () => {
    expect(HEALTH_RECIPES).toHaveLength(50);
    expect(HEALTH_WORKOUT_PRESETS).toHaveLength(14);
    expect(HEALTH_MEAL_SLOTS).toHaveLength(4);
    const counts = Object.fromEntries(
      HEALTH_MEAL_SLOTS.map((slot) => [
        slot.id,
        HEALTH_RECIPES.filter((recipe) => recipe.slot === slot.id).length,
      ]),
    );
    expect(counts).toEqual({ breakfast: 14, lunch: 14, dinner: 14, snack: 8 });
    expect(
      healthCatalogSchema.parse({
        mealSlots: HEALTH_MEAL_SLOTS,
        recipes: HEALTH_RECIPES,
        workoutPresets: HEALTH_WORKOUT_PRESETS,
        weeklyPattern: HEALTH_WEEKLY_PATTERN,
        habitIcons: [
          'water',
          'stretch',
          'book',
          'sugar',
          'sleep',
          'walk',
          'phoneOff',
          'meditation',
          'run',
        ],
        habitColors: ['mint', 'ice', 'lavender', 'rose', 'amber', 'cobalt'],
        weekdayKeys: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      }).recipes,
    ).toHaveLength(50);
  });
});

describe('health owner-local date', () => {
  function stubTimezoneDb(timezone: string | null): Database {
    return {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => (timezone ? [{ timezone }] : []),
          }),
        }),
      }),
    } as unknown as Database;
  }

  it('rolls today at the owner-timezone midnight, not UTC midnight', async () => {
    const now = new Date('2026-12-25T23:30:00.000Z');
    expect(isoDateInTimeZone(now, 'UTC')).toBe('2026-12-25');

    // UTC+14 is already the next calendar day.
    await expect(
      resolveOwnerToday(stubTimezoneDb('Pacific/Kiritimati'), 'u1', now),
    ).resolves.toEqual({ today: '2026-12-26', timezone: 'Pacific/Kiritimati' });
    // UTC+3 (default owner zone) is also already past midnight.
    await expect(resolveOwnerToday(stubTimezoneDb('Europe/Minsk'), 'u1', now)).resolves.toEqual({
      today: '2026-12-26',
      timezone: 'Europe/Minsk',
    });
    // UTC-8 is still the previous local day.
    await expect(
      resolveOwnerToday(stubTimezoneDb('America/Los_Angeles'), 'u1', now),
    ).resolves.toEqual({ today: '2026-12-25', timezone: 'America/Los_Angeles' });

    // Just after UTC midnight, a negative offset still reports the previous day.
    const afterUtcMidnight = new Date('2026-12-26T02:30:00.000Z');
    expect(isoDateInTimeZone(afterUtcMidnight, 'UTC')).toBe('2026-12-26');
    await expect(
      resolveOwnerToday(stubTimezoneDb('America/Los_Angeles'), 'u1', afterUtcMidnight),
    ).resolves.toEqual({ today: '2026-12-25', timezone: 'America/Los_Angeles' });
    await expect(resolveOwnerToday(stubTimezoneDb(null), 'u1', afterUtcMidnight)).resolves.toEqual({
      today: '2026-12-26',
      timezone: 'Europe/Minsk',
    });
  });
});

describe('health nutrition generator', () => {
  it('rotates small snack pool without adjacent repeats across 31 days', () => {
    const planByDate: MealPlanByDate = {};
    let date = '2026-11-20';
    for (let index = 0; index < 31; index += 1) {
      const day = makeDefaultDay({ recipes: HEALTH_RECIPES, planByDate, date });
      planByDate[date] = day;
      date = addDays(date, 1);
    }
    const dates = Object.keys(planByDate).sort();
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
      const seq = dates.map((d) => planByDate[d]![slot]!.recipeId);
      for (let i = 1; i < seq.length; i += 1) {
        expect(seq[i], `${slot} adjacent repeat on ${dates[i]}`).not.toBe(seq[i - 1]);
      }
      const unique = new Set(seq);
      if (slot === 'snack') expect(unique.size).toBeGreaterThanOrEqual(7);
      else expect(unique.size).toBeGreaterThanOrEqual(8);
    }
  });

  it('is deterministic for date/slot and reroll excludes the current recipe', () => {
    const planByDate: MealPlanByDate = {};
    const first = pickRecipe({
      recipes: HEALTH_RECIPES,
      planByDate,
      date: '2026-12-20',
      slot: 'breakfast',
      salt: 0,
    });
    const second = pickRecipe({
      recipes: HEALTH_RECIPES,
      planByDate,
      date: '2026-12-20',
      slot: 'breakfast',
      salt: 0,
    });
    expect(first?.id).toBe(second?.id);
    expect(first?.slot).toBe('breakfast');

    planByDate['2026-12-20'] = { breakfast: { recipeId: first!.id, status: 'planned' } };
    const rerolled = pickRecipe({
      recipes: HEALTH_RECIPES,
      planByDate,
      date: '2026-12-20',
      slot: 'breakfast',
      salt: 1,
      excludeId: first!.id,
    });
    expect(rerolled?.id).not.toBe(first?.id);
    expect(rerolled?.slot).toBe('breakfast');
  });
});

describe('health workout logic', () => {
  const sunday = '2026-12-20';

  it('maps weekly pattern with Sunday rest and resolves recommendations deterministically', () => {
    expect(patternFocusFor(HEALTH_WEEKLY_PATTERN, sunday)).toBe('rest');
    expect(patternFocusFor(HEALTH_WEEKLY_PATTERN, '2026-12-21')).toBe('fullbody');
    const rest = resolveWorkoutDay({
      presets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      date: sunday,
      stored: null,
    });
    expect(rest.isRest).toBe(true);
    expect(rest.presetId).toBeNull();

    const monday = resolveWorkoutDay({
      presets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      date: '2026-12-21',
      stored: null,
    });
    expect(monday.isRest).toBe(false);
    expect(monday.presetId).toBeTruthy();
    expect(monday.preset?.focus).toBe('fullbody');
  });

  it('rerolls away from current preset and picks light preset on rest days', () => {
    const restDay = rerollWorkout({
      presets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      date: sunday,
      stored: null,
    });
    expect(restDay).not.toBeNull();
    expect(restDay?.isLight).toBe(true);
    expect(['rest', 'mobility']).toContain(restDay?.preset.focus);

    const monday = resolveWorkoutDay({
      presets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      date: '2026-12-21',
      stored: null,
    });
    const stored: WorkoutStoredRow = {
      date: '2026-12-21',
      presetId: monday.presetId!,
      status: 'planned',
      isLight: false,
      itemsDone: {},
      salt: 0,
    };
    const rerolled = rerollWorkout({
      presets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      date: '2026-12-21',
      stored,
    });
    expect(rerolled?.preset.id).not.toBe(monday.presetId);
    expect(rerolled?.salt).toBe(1);

    const light = lightPreset({ presets: HEALTH_WORKOUT_PRESETS, date: sunday, salt: 0 });
    expect(['rest', 'mobility']).toContain(light?.focus);
  });

  it('builds complete items map and resolves stored light days', () => {
    const preset = HEALTH_WORKOUT_PRESETS[0]!;
    expect(Object.keys(allItemsDone(preset))).toHaveLength(preset.items.length);
    const resolved = resolveWorkoutDay({
      presets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      date: sunday,
      stored: {
        date: sunday,
        presetId: 'workout-14',
        status: 'planned',
        isLight: true,
        itemsDone: {},
        salt: 2,
      },
    });
    expect(resolved).toMatchObject({ presetId: 'workout-14', isLight: true, isRest: false });
  });
});

describe('health habit logic', () => {
  const habit = {
    startDate: '2026-11-01',
    schedule: 'daily' as const,
    logs: dayList('2026-12-09', '2026-12-20'),
  };

  it('counts current/best streaks and handles unscheduled days', () => {
    expect(currentStreak(habit, '2026-12-20')).toBe(12);
    expect(bestStreak(habit, '2026-12-20')).toBe(12);
    expect(
      currentStreak({ ...habit, logs: habit.logs.filter((d) => d !== '2026-12-20') }, '2026-12-20'),
    ).toBe(0);

    const weekdayHabit = {
      startDate: '2026-12-01',
      schedule: ['mon', 'wed'] as ('mon' | 'wed')[],
      logs: ['2026-12-14', '2026-12-16'],
    };
    expect(scheduledOn(weekdayHabit, '2026-12-16')).toBe(true);
    expect(scheduledOn(weekdayHabit, '2026-12-17')).toBe(false);
    // Today (Thursday) is not scheduled: streak falls back to the last scheduled day.
    expect(currentStreak(weekdayHabit, '2026-12-17')).toBe(1);
    expect(adherenceFor([weekdayHabit], dayList('2026-12-14', '2026-12-20'))).toBe(100);
  });
});

describe('health statistics', () => {
  const monday = '2026-12-21';
  const profile = {
    kcal: 2300,
    proteinG: 160,
    fatG: 75,
    carbsG: 240,
    sleepHours: 7.5,
    weightGoalKg: 82,
    startWeightKg: null,
  };
  const breakfast = HEALTH_RECIPES.find((recipe) => recipe.slot === 'breakfast')!;
  const measurements = [
    {
      date: '2026-12-14',
      weightKg: 83,
      sleepHours: 7,
      waistCm: 91,
      chestCm: null,
      hipsCm: null,
      armCm: null,
    },
    {
      date: '2026-12-20',
      weightKg: 82.6,
      sleepHours: 7.4,
      waistCm: 90,
      chestCm: null,
      hipsCm: null,
      armCm: null,
    },
  ];
  const habits = [
    {
      id: 'h1',
      startDate: '2026-12-14',
      schedule: 'daily' as const,
      logs: dayList('2026-12-14', '2026-12-20'),
    },
  ];

  it('computes weight/sleep/circumference/workouts/habits/nutrition over 7d', () => {
    const stats = computeHealthStatistics({
      today: '2026-12-20',
      period: '7d',
      profile,
      measurements,
      habits,
      mealEntries: [
        { date: '2026-12-20', recipeId: breakfast.id, status: 'done' },
        { date: '2026-12-19', recipeId: breakfast.id, status: 'done' },
        { date: '2026-12-18', recipeId: breakfast.id, status: 'planned' },
      ],
      workoutDays: [
        {
          date: monday,
          presetId: 'workout-01',
          status: 'done',
          isLight: false,
          itemsDone: {},
          salt: 0,
        },
      ],
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      recipes: HEALTH_RECIPES,
    });

    expect(stats.range).toMatchObject({ start: '2026-12-14', end: '2026-12-20' });
    expect(stats.weight.current).toBe(82.6);
    expect(stats.weight.start).toBe(83);
    expect(stats.weight.delta).toBe(-0.4);
    expect(stats.weight.goal).toBe(82);
    expect(stats.weight.toGoal).toBe(0.6);
    expect(stats.weight.series).toHaveLength(2);
    expect(stats.sleep.avg).toBe(7.2);
    expect(stats.circumferences.find((item) => item.key === 'waistCm')).toMatchObject({
      current: 90,
      delta: -1,
    });
    // Dec 14-20 has 6 non-rest scheduled days (Mon-Sat, Sunday rest); done workout on Dec 21 is outside range.
    expect(stats.workouts).toMatchObject({ done: 0, planned: 6, pct: 0, minutes: 0 });
    expect(stats.habits).toMatchObject({ adherence: 100, bestStreak: 7, count: 1 });
    expect(stats.nutrition).toMatchObject({
      avgKcal: breakfast.kcal,
      avgProtein: breakfast.proteinG,
      targetKcal: 2300,
      targetProtein: 160,
      planDays: 3,
      consumedDays: 2,
    });
  });

  it('includes a stored done day dynamically selected and its minutes', () => {
    const preset = HEALTH_WORKOUT_PRESETS.find((p) => p.id === 'workout-03')!;
    const stats = computeHealthStatistics({
      today: '2026-12-20',
      period: '7d',
      profile,
      measurements: [],
      habits: [],
      mealEntries: [],
      workoutDays: [
        {
          date: '2026-12-17',
          presetId: preset.id,
          status: 'done',
          isLight: false,
          itemsDone: {},
          salt: 0,
        },
      ],
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      recipes: HEALTH_RECIPES,
    });
    expect(stats.workouts.done).toBe(1);
    expect(stats.workouts.planned).toBe(6);
    expect(stats.workouts.pct).toBe(17);
    expect(stats.workouts.minutes).toBe(preset.durationMin);
    expect(stats.workouts.kcal).toBe(preset.kcal);
  });

  it('uses earliest real record for all range and tolerates empty data', () => {
    const stats = computeHealthStatistics({
      today: '2026-12-20',
      period: 'all',
      profile,
      measurements: [
        {
          date: '2026-01-05',
          weightKg: 90,
          sleepHours: null,
          waistCm: null,
          chestCm: null,
          hipsCm: null,
          armCm: null,
        },
      ],
      habits: [],
      mealEntries: [],
      workoutDays: [],
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      recipes: HEALTH_RECIPES,
    });
    expect(stats.range.start).toBe('2026-01-05');
    expect(stats.range.truncated).toBe(false);
    expect(stats.weight.start).toBe(90);
    expect(stats.sleep.avg).toBeNull();
  });

  it('computes weight progress for gain goals and clamps to 0..100', () => {
    const gain = { ...profile, weightGoalKg: 90, startWeightKg: 80 };
    const statsAt = (weightKg: number) =>
      computeHealthStatistics({
        today: '2026-12-20',
        period: '30d',
        profile: gain,
        measurements: [
          {
            date: '2026-12-15',
            weightKg,
            sleepHours: null,
            waistCm: null,
            chestCm: null,
            hipsCm: null,
            armCm: null,
          },
        ],
        habits: [],
        mealEntries: [],
        workoutDays: [],
        weeklyPattern: HEALTH_WEEKLY_PATTERN,
        workoutPresets: HEALTH_WORKOUT_PRESETS,
        recipes: HEALTH_RECIPES,
      });

    expect(statsAt(84).weight.progress).toBe(40);
    expect(statsAt(95).weight.progress).toBe(100);
    expect(statsAt(78).weight.progress).toBe(0);
    expect(statsAt(90).weight.progress).toBe(100);

    // Loss goals keep the original direction.
    const loss = { ...profile, weightGoalKg: 80, startWeightKg: 90 };
    const lossStats = computeHealthStatistics({
      today: '2026-12-20',
      period: '30d',
      profile: loss,
      measurements: [
        {
          date: '2026-12-15',
          weightKg: 85,
          sleepHours: null,
          waistCm: null,
          chestCm: null,
          hipsCm: null,
          armCm: null,
        },
      ],
      habits: [],
      mealEntries: [],
      workoutDays: [],
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      recipes: HEALTH_RECIPES,
    });
    expect(lossStats.weight.progress).toBe(50);
  });

  it('does not count done rest-day rows toward workout completion', () => {
    const stats = computeHealthStatistics({
      today: '2026-12-20',
      period: '7d',
      profile,
      measurements: [],
      habits: [],
      mealEntries: [],
      workoutDays: [
        {
          date: '2026-12-20', // Sunday is a rest day in the weekly pattern
          presetId: 'workout-13',
          status: 'done',
          isLight: true,
          itemsDone: {},
          salt: 0,
        },
        {
          date: '2026-12-17',
          presetId: 'workout-03',
          status: 'done',
          isLight: false,
          itemsDone: {},
          salt: 0,
        },
      ],
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      recipes: HEALTH_RECIPES,
    });
    const thursdayPreset = HEALTH_WORKOUT_PRESETS.find((preset) => preset.id === 'workout-03')!;
    expect(stats.workouts).toMatchObject({
      done: 1,
      planned: 6,
      pct: 17,
      minutes: thursdayPreset.durationMin,
      kcal: thursdayPreset.kcal,
    });
    expect(stats.workouts.done).toBeLessThanOrEqual(stats.workouts.planned);
  });

  it('computes window starts and query bounds for 7d, 30d, 90d, year and all', () => {
    const today = '2026-12-20';
    expect(statisticsWindowStart(today, '7d')).toBe('2026-12-14');
    expect(statisticsWindowStart(today, '30d')).toBe('2026-11-21');
    expect(statisticsWindowStart(today, '90d')).toBe(addDays(today, -89));
    expect(statisticsWindowStart(today, 'year')).toBe(addDays(today, -364));
    expect(statisticsWindowStart(today, 'all')).toBeNull();

    expect(statisticsQueryBounds(today, '7d')).toEqual({
      from: '2026-12-14',
      workoutsFrom: '2026-12-10',
      to: today,
    });
    expect(statisticsQueryBounds(today, '90d').workoutsFrom).toBe(addDays(today, -93));
    expect(statisticsQueryBounds(today, 'year')).toEqual({
      from: addDays(today, -364),
      workoutsFrom: addDays(today, -368),
      to: today,
    });
    expect(statisticsQueryBounds(today, 'all')).toEqual({
      from: null,
      workoutsFrom: null,
      to: today,
    });

    for (const period of ['7d', '30d', '90d', 'year'] as const) {
      const stats = computeHealthStatistics({
        today,
        period,
        profile,
        measurements: [],
        habits: [],
        mealEntries: [],
        workoutDays: [],
        weeklyPattern: HEALTH_WEEKLY_PATTERN,
        workoutPresets: HEALTH_WORKOUT_PRESETS,
        recipes: HEALTH_RECIPES,
      });
      expect(stats.range).toEqual({
        start: statisticsWindowStart(today, period),
        end: today,
        dataStart: null,
        truncated: false,
      });
    }

    const stats90 = computeHealthStatistics({
      today,
      period: '90d',
      profile,
      measurements,
      habits,
      mealEntries: [],
      workoutDays: [],
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      recipes: HEALTH_RECIPES,
    });
    expect(stats90.range.start).toBe(addDays(today, -89));
    expect(stats90.range.end).toBe(today);
  });
});
