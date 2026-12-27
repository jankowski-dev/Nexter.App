import {
  HEALTH_MEASUREMENT_CIRCUMFERENCE_KEYS,
  type HealthCircumferenceStat,
  type HealthPeriod,
  type HealthRecipe,
  type HealthStatistics,
  type HealthWeeklyPatternEntry,
  type HealthWorkoutPreset,
} from '@nexter/contracts';
import { addDays, dayList } from './health-date';
import { bestStreak, scheduledOn, type HabitLike } from './health-habits.logic';
import { clamp, mean, roundTo } from './health-prng';
import { patternFocusFor, resolveWorkoutDay, type WorkoutStoredRow } from './health-workout.logic';

export interface StatsMeasurement {
  date: string;
  weightKg: number;
  sleepHours: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  armCm: number | null;
}

export interface StatsMealEntry {
  date: string;
  recipeId: string;
  status: 'planned' | 'done' | 'skipped';
}

export interface StatsProfile {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  sleepHours: number;
  weightGoalKg: number;
  startWeightKg: number | null;
}

export interface ComputeHealthStatisticsInput {
  today: string;
  period: HealthPeriod;
  profile: StatsProfile;
  measurements: readonly StatsMeasurement[];
  habits: readonly (HabitLike & { id: string })[];
  mealEntries: readonly StatsMealEntry[];
  workoutDays: readonly WorkoutStoredRow[];
  weeklyPattern: readonly HealthWeeklyPatternEntry[];
  workoutPresets: readonly HealthWorkoutPreset[];
  recipes: readonly HealthRecipe[];
}

const CIRC_LABELS: Record<(typeof HEALTH_MEASUREMENT_CIRCUMFERENCE_KEYS)[number], string> = {
  waistCm: 'Талия',
  chestCm: 'Грудь',
  hipsCm: 'Бёдра',
  armCm: 'Плечо',
};

export const WORKOUT_HISTORY_WINDOW_DAYS = 4;

export function statisticsWindowStart(today: string, period: HealthPeriod): string | null {
  if (period === 'all') return null;
  const days = period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : 365;
  return addDays(today, -(days - 1));
}

/**
 * Query bounds for statistics: non-all periods only need rows from the range
 * start onward (plus the 4-day workout history needed to resolve a day).
 * `all` stays unbounded.
 */
export function statisticsQueryBounds(
  today: string,
  period: HealthPeriod,
): { from: string | null; workoutsFrom: string | null; to: string } {
  const from = statisticsWindowStart(today, period);
  return {
    from,
    workoutsFrom: from ? addDays(from, -WORKOUT_HISTORY_WINDOW_DAYS) : null,
    to: today,
  };
}

function rangeFor(input: ComputeHealthStatisticsInput): {
  start: string;
  end: string;
  dataStart: string | null;
  truncated: boolean;
} {
  const today = input.today;
  const measurementDates = input.measurements
    .map((item) => item.date)
    .filter((value) => Boolean(value) && value <= today)
    .sort();
  let start: string;
  if (input.period === 'all') {
    const candidates: string[] = [];
    if (measurementDates.length) candidates.push(measurementDates[0]!);
    input.habits.forEach((habit) => {
      if (habit.startDate) candidates.push(habit.startDate);
    });
    input.mealEntries.forEach((entry) => candidates.push(entry.date));
    input.workoutDays.forEach((day) => candidates.push(day.date));
    const valid = candidates.filter((value) => Boolean(value) && value <= today).sort();
    start = valid[0] || today;
    if (start > today) start = today;
  } else {
    start = statisticsWindowStart(today, input.period) ?? today;
  }
  const dataStart = measurementDates[0] ?? null;
  return {
    start,
    end: today,
    dataStart,
    truncated: Boolean(dataStart && start < dataStart),
  };
}

export function computeHealthStatistics(input: ComputeHealthStatisticsInput): HealthStatistics {
  const today = input.today;
  const range = rangeFor(input);
  const profile = input.profile;
  const all = input.measurements.slice().sort((a, b) => a.date.localeCompare(b.date));
  const filtered = all.filter((m) => m.date >= range.start && m.date <= range.end);

  /* Weight */
  const latest = all.filter((m) => m.date <= today).at(-1) || null;
  const currentWeight = latest ? latest.weightKg : null;
  const weightSeries = filtered.map((m) => ({ date: m.date, weightKg: m.weightKg }));
  const wDelta =
    weightSeries.length >= 2
      ? roundTo(weightSeries[weightSeries.length - 1]!.weightKg - weightSeries[0]!.weightKg, 2)
      : null;
  const goalW = profile.weightGoalKg;
  const startW =
    profile.startWeightKg ?? (all[0] ? all[0].weightKg : null) ?? currentWeight ?? goalW;
  let weightProgress = 0;
  if (currentWeight != null) {
    if (startW < goalW) {
      // Gain goal: progress from start up to the target.
      weightProgress = roundTo(
        clamp(((currentWeight - startW) / (goalW - startW)) * 100, 0, 100),
        1,
      );
    } else if (startW > goalW) {
      // Loss goal: progress from start down to the target.
      weightProgress = roundTo(
        clamp(((startW - currentWeight) / (startW - goalW)) * 100, 0, 100),
        1,
      );
    } else if (currentWeight === goalW) {
      weightProgress = 100;
    }
  }
  const toGoal = currentWeight != null ? roundTo(Math.max(0, currentWeight - goalW), 2) : null;

  /* Sleep */
  const sleepSeries = filtered
    .filter((m) => m.sleepHours != null)
    .map((m) => ({ date: m.date, hours: m.sleepHours as number }));
  const sleepAvg = sleepSeries.length
    ? roundTo(mean(sleepSeries.map((point) => point.hours)), 2)
    : null;

  /* Circumferences */
  const circumferences: HealthCircumferenceStat[] = HEALTH_MEASUREMENT_CIRCUMFERENCE_KEYS.map(
    (key) => {
      const withField = filtered.filter((m) => m[key] != null);
      const latestAll =
        all
          .slice()
          .reverse()
          .find((m) => m[key] != null) || null;
      const current = latestAll ? (latestAll[key] as number) : null;
      const delta =
        withField.length >= 2
          ? roundTo((withField.at(-1)![key] as number) - (withField[0]![key] as number), 2)
          : null;
      return { key, label: CIRC_LABELS[key], current, delta };
    },
  );

  /* Workouts: scheduled non-rest days within the selected period. */
  const rangeDays = dayList(range.start, range.end);
  const plannedDates = rangeDays.filter(
    (date) => date <= today && patternFocusFor(input.weeklyPattern, date) !== 'rest',
  );
  const plannedSet = new Set(plannedDates);
  const historyByDate: Record<string, WorkoutStoredRow | undefined> = {};
  input.workoutDays.forEach((row) => {
    historyByDate[row.date] = row;
  });
  // Rest-day rows (for example a light stretch stored on a Sunday) are not part
  // of the scheduled workout plan, so they never count toward completion.
  const doneRows = input.workoutDays
    .filter(
      (row) =>
        row.status === 'done' &&
        row.date >= range.start &&
        row.date <= range.end &&
        plannedSet.has(row.date),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  let workoutMinutes = 0;
  let workoutKcal = 0;
  doneRows.forEach((row) => {
    const storedPreset = input.workoutPresets.find((preset) => preset.id === row.presetId);
    const resolved = storedPreset
      ? storedPreset
      : resolveWorkoutDay({
          presets: input.workoutPresets,
          weeklyPattern: input.weeklyPattern,
          date: row.date,
          stored: row,
          historyByDate,
        }).preset;
    if (resolved) {
      workoutMinutes += Number(resolved.durationMin) || 0;
      workoutKcal += Number(resolved.kcal) || 0;
    }
  });
  const workoutPlanPct = plannedDates.length
    ? Math.min(100, Math.round((doneRows.length / plannedDates.length) * 100))
    : 0;

  /* Habits */
  let bestStreakAll = 0;
  input.habits.forEach((habit) => {
    const value = bestStreak(habit, today);
    if (value > bestStreakAll) bestStreakAll = value;
  });
  const habitDaysByHabit = input.habits.map((habit) => {
    const start = habit.startDate > range.start ? habit.startDate : range.start;
    return {
      habit,
      days: start <= today ? dayList(start, today).filter((date) => date <= today) : [],
    };
  });
  const habitRates: number[] = [];
  habitDaysByHabit.forEach(({ habit, days }) => {
    const scheduled = days.filter((date) => scheduledOn(habit, date));
    if (!scheduled.length) return;
    const logs = new Set(habit.logs);
    habitRates.push((scheduled.filter((date) => logs.has(date)).length / scheduled.length) * 100);
  });
  const adherence = habitRates.length
    ? Math.round(habitRates.reduce((sum, rate) => sum + rate, 0) / habitRates.length)
    : 0;

  /* Nutrition: averages use days with at least one logged (done) meal. */
  const recipesById = new Map(input.recipes.map((recipe) => [recipe.id, recipe]));
  const entriesByDate = new Map<string, StatsMealEntry[]>();
  input.mealEntries.forEach((entry) => {
    if (entry.date < range.start || entry.date > range.end || entry.date > today) return;
    const list = entriesByDate.get(entry.date) || [];
    list.push(entry);
    entriesByDate.set(entry.date, list);
  });
  const planDays = entriesByDate.size;
  const consumedKcal: number[] = [];
  const consumedProtein: number[] = [];
  entriesByDate.forEach((entries) => {
    let kcal = 0;
    let protein = 0;
    let anyDone = false;
    entries.forEach((entry) => {
      if (entry.status !== 'done') return;
      const recipe = recipesById.get(entry.recipeId);
      if (!recipe) return;
      kcal += recipe.kcal;
      protein += recipe.proteinG;
      anyDone = true;
    });
    if (anyDone) {
      consumedKcal.push(kcal);
      consumedProtein.push(protein);
    }
  });

  return {
    period: input.period,
    range,
    weight: {
      current: currentWeight,
      start: startW,
      delta: wDelta,
      goal: goalW,
      progress: weightProgress,
      toGoal,
      series: weightSeries,
    },
    sleep: {
      avg: sleepAvg,
      goal: profile.sleepHours,
      series: sleepSeries,
    },
    circumferences,
    workouts: {
      done: doneRows.length,
      planned: plannedDates.length,
      pct: workoutPlanPct,
      minutes: roundTo(workoutMinutes, 0),
      kcal: roundTo(workoutKcal, 0),
    },
    habits: {
      adherence,
      bestStreak: bestStreakAll,
      count: input.habits.length,
    },
    nutrition: {
      avgKcal: consumedKcal.length ? Math.round(mean(consumedKcal)) : 0,
      avgProtein: consumedProtein.length ? Math.round(mean(consumedProtein)) : 0,
      targetKcal: profile.kcal,
      targetProtein: profile.proteinG,
      planDays,
      consumedDays: consumedKcal.length,
    },
  };
}
