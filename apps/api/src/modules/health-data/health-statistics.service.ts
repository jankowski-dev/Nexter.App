import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNull } from 'drizzle-orm';
import {
  habits,
  healthHabitLogs,
  healthMealPlanEntries,
  healthMeasurements,
  healthProfiles,
  healthWorkoutDays,
  type Database,
} from '@nexter/db';
import {
  HEALTH_PROFILE_DEFAULTS,
  HEALTH_WEEKDAY_KEYS,
  type HealthHabitSchedule,
  type HealthPeriod,
  type HealthStatistics,
} from '@nexter/contracts';
import { DB } from '../../shared/db/db.module';
import { HealthCatalogService } from './health-catalog.service';
import { resolveOwnerToday } from './health-date';
import type { HabitLike } from './health-habits.logic';
import {
  computeHealthStatistics,
  statisticsQueryBounds,
  type StatsMealEntry,
  type StatsMeasurement,
  type StatsProfile,
} from './health-statistics.logic';
import type { WorkoutStoredRow } from './health-workout.logic';

function toNumber(value: string | number | null): number | null {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function scheduleFromRow(row: {
  scheduleMode: string;
  scheduleDays: string[];
}): HealthHabitSchedule {
  if (row.scheduleMode !== 'weekdays') return 'daily';
  const selected = new Set(row.scheduleDays || []);
  const days = HEALTH_WEEKDAY_KEYS.filter((key) => selected.has(key));
  return days.length ? days : 'daily';
}

@Injectable()
export class HealthStatisticsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly catalog: HealthCatalogService,
  ) {}

  async get(userId: string, period: HealthPeriod): Promise<HealthStatistics> {
    const { today } = await resolveOwnerToday(this.db, userId);
    const bounds = statisticsQueryBounds(today, period);

    const [profileRow] = await this.db
      .select()
      .from(healthProfiles)
      .where(eq(healthProfiles.userId, userId))
      .limit(1);
    const profile: StatsProfile = profileRow
      ? {
          kcal: profileRow.kcal,
          proteinG: profileRow.proteinG,
          fatG: profileRow.fatG,
          carbsG: profileRow.carbsG,
          sleepHours: toNumber(profileRow.sleepHours) ?? HEALTH_PROFILE_DEFAULTS.sleepHours,
          weightGoalKg: toNumber(profileRow.weightGoalKg) ?? HEALTH_PROFILE_DEFAULTS.weightGoalKg,
          startWeightKg: toNumber(profileRow.startWeightKg),
        }
      : {
          ...HEALTH_PROFILE_DEFAULTS,
          startWeightKg: null,
        };

    const measurementRows = await this.db
      .select()
      .from(healthMeasurements)
      .where(
        bounds.from
          ? and(
              eq(healthMeasurements.userId, userId),
              gte(healthMeasurements.measuredOn, bounds.from),
            )
          : eq(healthMeasurements.userId, userId),
      )
      .orderBy(asc(healthMeasurements.measuredOn));
    const measurements: StatsMeasurement[] = measurementRows.map((row) => ({
      date: row.measuredOn,
      weightKg: toNumber(row.weightKg) ?? 0,
      sleepHours: toNumber(row.sleepHours),
      waistCm: toNumber(row.waistCm),
      chestCm: toNumber(row.chestCm),
      hipsCm: toNumber(row.hipsCm),
      armCm: toNumber(row.armCm),
    }));

    const habitRows = await this.db
      .select()
      .from(habits)
      .where(and(eq(habits.userId, userId), isNull(habits.archivedAt)))
      .orderBy(asc(habits.startedOn));
    const habitIds = habitRows.map((row) => row.id);
    const logRows = habitIds.length
      ? await this.db
          .select({ habitId: healthHabitLogs.habitId, logDate: healthHabitLogs.logDate })
          .from(healthHabitLogs)
          .where(
            and(
              eq(healthHabitLogs.userId, userId),
              inArray(healthHabitLogs.habitId, habitIds),
              ...(bounds.from ? [gte(healthHabitLogs.logDate, bounds.from)] : []),
            ),
          )
          .orderBy(asc(healthHabitLogs.logDate))
      : [];
    const logsByHabit = new Map<string, string[]>();
    logRows.forEach((row) => {
      const list = logsByHabit.get(row.habitId) || [];
      list.push(row.logDate);
      logsByHabit.set(row.habitId, list);
    });
    const habitInputs: (HabitLike & { id: string })[] = habitRows.map((row) => ({
      id: row.id,
      startDate: row.startedOn,
      schedule: scheduleFromRow(row),
      logs: logsByHabit.get(row.id) || [],
    }));

    const mealRows = await this.db
      .select({
        planDate: healthMealPlanEntries.planDate,
        recipeId: healthMealPlanEntries.recipeId,
        status: healthMealPlanEntries.status,
      })
      .from(healthMealPlanEntries)
      .where(
        bounds.from
          ? and(
              eq(healthMealPlanEntries.userId, userId),
              gte(healthMealPlanEntries.planDate, bounds.from),
            )
          : eq(healthMealPlanEntries.userId, userId),
      )
      .orderBy(asc(healthMealPlanEntries.planDate));
    const mealEntries: StatsMealEntry[] = mealRows.map((row) => ({
      date: row.planDate,
      recipeId: row.recipeId,
      status: row.status === 'done' || row.status === 'skipped' ? row.status : 'planned',
    }));

    const workoutRows = await this.db
      .select()
      .from(healthWorkoutDays)
      .where(
        bounds.workoutsFrom
          ? and(
              eq(healthWorkoutDays.userId, userId),
              gte(healthWorkoutDays.workoutDate, bounds.workoutsFrom),
            )
          : eq(healthWorkoutDays.userId, userId),
      )
      .orderBy(asc(healthWorkoutDays.workoutDate));
    const workoutDays: WorkoutStoredRow[] = workoutRows.map((row) => ({
      date: row.workoutDate,
      presetId: row.presetId,
      status: row.status === 'done' || row.status === 'skipped' ? row.status : 'planned',
      isLight: row.isLight,
      itemsDone: row.itemsDone || {},
      salt: row.salt,
    }));

    return computeHealthStatistics({
      today,
      period,
      profile,
      measurements,
      habits: habitInputs,
      mealEntries,
      workoutDays,
      weeklyPattern: this.catalog.weeklyPattern(),
      workoutPresets: this.catalog.workoutPresets(),
      recipes: this.catalog.recipes(),
    });
  }
}
