import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import {
  healthWorkoutDays,
  type Database,
  type DbExecutor,
  type HealthWorkoutDayRecord,
} from '@nexter/db';
import type {
  HealthWorkoutDay,
  HealthWorkoutDaysQuery,
  HealthWorkoutDaysResponse,
  HealthWorkoutItemToggleRequest,
  HealthWorkoutPresetRequest,
  HealthWorkoutStatusRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { HealthCatalogService } from './health-catalog.service';
import { addDays, dayList, daysBetweenIso, isIsoDate, resolveOwnerToday } from './health-date';
import {
  allItemsDone,
  resolveWorkoutDay,
  rerollWorkout,
  type ResolvedWorkoutDay,
  type WorkoutStoredRow,
} from './health-workout.logic';

interface HealthMeta {
  ip?: string;
  userAgent?: string;
}

function normalizeItems(
  value: Record<string, boolean> | null | undefined,
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  Object.entries(value || {}).forEach(([key, done]) => {
    if (done) result[key] = true;
  });
  return result;
}

function rowToStored(row: HealthWorkoutDayRecord): WorkoutStoredRow {
  return {
    date: row.workoutDate,
    presetId: row.presetId,
    status: row.status === 'done' || row.status === 'skipped' ? row.status : 'planned',
    isLight: row.isLight,
    itemsDone: normalizeItems(row.itemsDone),
    salt: row.salt,
  };
}

const WORKOUT_LOCKED_MESSAGE = 'Верните тренировку в план, чтобы изменить упражнения';

function assertWorkoutUnlocked(row: WorkoutStoredRow | null): void {
  if (row && (row.status === 'done' || row.status === 'skipped')) {
    throw new ConflictException({
      code: 'HEALTH_WORKOUT_LOCKED',
      message: WORKOUT_LOCKED_MESSAGE,
    });
  }
}

function toContract(day: ResolvedWorkoutDay): HealthWorkoutDay {
  return {
    date: day.date,
    presetId: day.presetId,
    isRest: day.isRest,
    isLight: day.isLight,
    status: day.status,
    itemsDone: normalizeItems(day.itemsDone),
  };
}

function snapshot(day: {
  presetId: string;
  status: string;
  isLight: boolean;
  itemsDone: Record<string, boolean>;
  salt?: number;
}) {
  return {
    presetId: day.presetId,
    status: day.status,
    isLight: day.isLight,
    itemsDone: normalizeItems(day.itemsDone),
  };
}

@Injectable()
export class HealthWorkoutsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly catalog: HealthCatalogService,
  ) {}

  private assertDate(date: string): void {
    if (!isIsoDate(date)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Некорректная дата' });
    }
  }

  private async loadStored(
    executor: DbExecutor,
    userId: string,
    date: string,
  ): Promise<WorkoutStoredRow | null> {
    const [row] = await executor
      .select()
      .from(healthWorkoutDays)
      .where(and(eq(healthWorkoutDays.userId, userId), eq(healthWorkoutDays.workoutDate, date)))
      .limit(1);
    return row ? rowToStored(row) : null;
  }

  private async loadHistory(
    executor: DbExecutor,
    userId: string,
    date: string,
    days = 4,
  ): Promise<Record<string, WorkoutStoredRow | undefined>> {
    const rows = await executor
      .select()
      .from(healthWorkoutDays)
      .where(
        and(
          eq(healthWorkoutDays.userId, userId),
          gte(healthWorkoutDays.workoutDate, addDays(date, -days)),
          lte(healthWorkoutDays.workoutDate, addDays(date, -1)),
        ),
      )
      .orderBy(asc(healthWorkoutDays.workoutDate));
    const map: Record<string, WorkoutStoredRow | undefined> = {};
    rows.forEach((row) => {
      map[row.workoutDate] = rowToStored(row);
    });
    return map;
  }

  private async resolveDay(
    executor: DbExecutor,
    userId: string,
    date: string,
  ): Promise<{ resolved: ResolvedWorkoutDay; stored: WorkoutStoredRow | null }> {
    const stored = await this.loadStored(executor, userId, date);
    const historyByDate = await this.loadHistory(executor, userId, date);
    const resolved = resolveWorkoutDay({
      presets: this.catalog.workoutPresets(),
      weeklyPattern: this.catalog.weeklyPattern(),
      date,
      stored,
      historyByDate,
    });
    return { resolved, stored };
  }

  private resolveStored(row: WorkoutStoredRow): ResolvedWorkoutDay {
    return resolveWorkoutDay({
      presets: this.catalog.workoutPresets(),
      weeklyPattern: this.catalog.weeklyPattern(),
      date: row.date,
      stored: row,
    });
  }

  private async upsert(
    tx: DbExecutor,
    userId: string,
    date: string,
    values: {
      presetId: string;
      status: string;
      isLight: boolean;
      itemsDone: Record<string, boolean>;
      salt: number;
    },
  ): Promise<HealthWorkoutDayRecord> {
    const [row] = await tx
      .insert(healthWorkoutDays)
      .values({
        userId,
        workoutDate: date,
        presetId: values.presetId,
        status: values.status,
        isLight: values.isLight,
        itemsDone: values.itemsDone,
        salt: values.salt,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [healthWorkoutDays.userId, healthWorkoutDays.workoutDate],
        set: {
          presetId: values.presetId,
          status: values.status,
          isLight: values.isLight,
          itemsDone: values.itemsDone,
          salt: values.salt,
          updatedAt: new Date(),
        },
      })
      .returning();
    if (!row) throw new Error('Failed to save workout day');
    return row;
  }

  async getDay(userId: string, date: string): Promise<HealthWorkoutDay> {
    this.assertDate(date);
    const { resolved } = await this.resolveDay(this.db, userId, date);
    return toContract(resolved);
  }

  async listDays(
    userId: string,
    query: HealthWorkoutDaysQuery,
  ): Promise<HealthWorkoutDaysResponse> {
    this.assertDate(query.from);
    this.assertDate(query.to);
    if (daysBetweenIso(query.from, query.to) > 366) {
      throw new BadRequestException({
        code: 'HEALTH_RANGE_TOO_LONG',
        message: 'Слишком длинный период',
      });
    }
    const rows = await this.db
      .select()
      .from(healthWorkoutDays)
      .where(
        and(
          eq(healthWorkoutDays.userId, userId),
          gte(healthWorkoutDays.workoutDate, addDays(query.from, -4)),
          lte(healthWorkoutDays.workoutDate, query.to),
        ),
      )
      .orderBy(asc(healthWorkoutDays.workoutDate));
    const storedByDate: Record<string, WorkoutStoredRow | undefined> = {};
    rows.forEach((row) => {
      storedByDate[row.workoutDate] = rowToStored(row);
    });
    const data = dayList(query.from, query.to).map((date) => {
      const resolved = resolveWorkoutDay({
        presets: this.catalog.workoutPresets(),
        weeklyPattern: this.catalog.weeklyPattern(),
        date,
        stored: storedByDate[date] ?? null,
        historyByDate: storedByDate,
      });
      return toContract(resolved);
    });
    return { data };
  }

  async rerollDay(userId: string, date: string, meta: HealthMeta): Promise<HealthWorkoutDay> {
    this.assertDate(date);
    const stored = await this.loadStored(this.db, userId, date);
    assertWorkoutUnlocked(stored);
    const historyByDate = await this.loadHistory(this.db, userId, date);
    const next = rerollWorkout({
      presets: this.catalog.workoutPresets(),
      weeklyPattern: this.catalog.weeklyPattern(),
      date,
      stored,
      historyByDate,
    });
    if (!next) {
      throw new BadRequestException({
        code: 'HEALTH_WORKOUT_NO_ALTERNATIVE',
        message: 'Других тренировок пока нет',
      });
    }
    const before = stored ? snapshot(stored) : null;

    return this.db.transaction(async (tx) => {
      const row = await this.upsert(tx, userId, date, {
        presetId: next.preset.id,
        status: 'planned',
        isLight: next.isLight,
        itemsDone: {},
        salt: next.salt,
      });
      const storedRow = rowToStored(row);
      const after = snapshot(storedRow);
      await this.audit.log(
        {
          userId,
          action: 'health.workout_rerolled',
          entityType: 'health_workout_day',
          entityId: date,
          before,
          after,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return toContract(this.resolveStored(storedRow));
    });
  }

  async setPreset(
    userId: string,
    date: string,
    input: HealthWorkoutPresetRequest,
    meta: HealthMeta,
  ): Promise<HealthWorkoutDay> {
    this.assertDate(date);
    const preset = this.catalog.workoutPresets().find((item) => item.id === input.presetId);
    if (!preset) {
      throw new BadRequestException({
        code: 'HEALTH_WORKOUT_PRESET_NOT_FOUND',
        message: 'Тренировка не найдена',
      });
    }
    const existing = await this.loadStored(this.db, userId, date);
    assertWorkoutUnlocked(existing);
    const isLight = input.light ?? (preset.focus === 'rest' || preset.focus === 'mobility');
    const values = {
      presetId: preset.id,
      status: 'planned',
      isLight,
      itemsDone: {},
      salt: existing?.salt ?? 0,
    };
    const before = existing ? snapshot(existing) : null;

    return this.db.transaction(async (tx) => {
      const row = await this.upsert(tx, userId, date, values);
      const storedRow = rowToStored(row);
      await this.audit.log(
        {
          userId,
          action: 'health.workout_preset_set',
          entityType: 'health_workout_day',
          entityId: date,
          before,
          after: snapshot(storedRow),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return toContract(this.resolveStored(storedRow));
    });
  }

  async setStatus(
    userId: string,
    date: string,
    input: HealthWorkoutStatusRequest,
    meta: HealthMeta,
  ): Promise<HealthWorkoutDay> {
    this.assertDate(date);
    if (input.status !== 'planned') {
      const { today } = await resolveOwnerToday(this.db, userId);
      if (date > today) {
        throw new BadRequestException({
          code: 'HEALTH_WORKOUT_FUTURE_DATE',
          message: 'Нельзя завершить тренировку на будущую дату',
        });
      }
    }
    const { resolved, stored } = await this.resolveDay(this.db, userId, date);

    if (input.status === 'planned') {
      if (!stored) return toContract(resolved);
      if (stored.status === 'planned' && Object.keys(stored.itemsDone).length === 0) {
        return toContract(resolved);
      }
      return this.db.transaction(async (tx) => {
        const row = await this.upsert(tx, userId, date, {
          presetId: stored.presetId,
          status: 'planned',
          isLight: resolved.isLight,
          itemsDone: {},
          salt: stored.salt,
        });
        const storedRow = rowToStored(row);
        await this.audit.log(
          {
            userId,
            action: 'health.workout_status_updated',
            entityType: 'health_workout_day',
            entityId: date,
            before: snapshot(stored),
            after: snapshot(storedRow),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
        return toContract(this.resolveStored(storedRow));
      });
    }

    if (!resolved.preset || !resolved.presetId) {
      throw new BadRequestException({
        code: 'HEALTH_WORKOUT_REST_DAY',
        message: 'На этот день тренировка не запланирована',
      });
    }
    const preset = resolved.preset;
    const itemsDone =
      input.status === 'done' ? allItemsDone(preset) : normalizeItems(stored?.itemsDone);
    const values = {
      presetId: resolved.presetId,
      status: input.status,
      isLight: resolved.isLight,
      itemsDone,
      salt: stored?.salt ?? resolved.salt,
    };
    const before = stored ? snapshot(stored) : null;

    return this.db.transaction(async (tx) => {
      const row = await this.upsert(tx, userId, date, values);
      const storedRow = rowToStored(row);
      await this.audit.log(
        {
          userId,
          action: input.status === 'done' ? 'health.workout_completed' : 'health.workout_skipped',
          entityType: 'health_workout_day',
          entityId: date,
          before,
          after: snapshot(storedRow),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return toContract(this.resolveStored(storedRow));
    });
  }

  async toggleItem(
    userId: string,
    date: string,
    itemId: string,
    input: HealthWorkoutItemToggleRequest,
    meta: HealthMeta,
  ): Promise<HealthWorkoutDay> {
    this.assertDate(date);
    const { today } = await resolveOwnerToday(this.db, userId);
    if (date > today) {
      throw new BadRequestException({
        code: 'HEALTH_WORKOUT_FUTURE_DATE',
        message: 'Нельзя завершить тренировку на будущую дату',
      });
    }
    const { resolved, stored } = await this.resolveDay(this.db, userId, date);
    if (!resolved.preset || !resolved.presetId) {
      throw new BadRequestException({
        code: 'HEALTH_WORKOUT_REST_DAY',
        message: 'На этот день тренировка не запланирована',
      });
    }
    if (resolved.status === 'done' || resolved.status === 'skipped') {
      throw new ConflictException({
        code: 'HEALTH_WORKOUT_LOCKED',
        message: WORKOUT_LOCKED_MESSAGE,
      });
    }
    if (!resolved.preset.items.some((item) => item.id === itemId)) {
      throw new BadRequestException({
        code: 'HEALTH_WORKOUT_ITEM_NOT_FOUND',
        message: 'Упражнение не найдено в этой тренировке',
      });
    }

    const nextItems = normalizeItems(stored?.itemsDone ?? resolved.itemsDone);
    if (input.done) nextItems[itemId] = true;
    else delete nextItems[itemId];

    const values = {
      presetId: resolved.presetId,
      status: 'planned',
      isLight: resolved.isLight,
      itemsDone: nextItems,
      salt: stored?.salt ?? resolved.salt,
    };
    const before = stored ? snapshot(stored) : null;

    return this.db.transaction(async (tx) => {
      const row = await this.upsert(tx, userId, date, values);
      const storedRow = rowToStored(row);
      await this.audit.log(
        {
          userId,
          action: 'health.workout_item_toggled',
          entityType: 'health_workout_day',
          entityId: `${date}:${itemId}`,
          before,
          after: snapshot(storedRow),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return toContract(this.resolveStored(storedRow));
    });
  }
}
