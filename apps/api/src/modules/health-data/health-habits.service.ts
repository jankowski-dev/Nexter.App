import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import {
  habits,
  healthHabitLogs,
  type Database,
  type DbExecutor,
  type HabitRecord,
} from '@nexter/db';
import {
  HEALTH_HABIT_COLORS,
  HEALTH_HABIT_ICONS,
  HEALTH_WEEKDAY_KEYS,
  type HealthHabit,
  type HealthHabitColor,
  type HealthHabitCreateRequest,
  type HealthHabitIcon,
  type HealthHabitListQuery,
  type HealthHabitLogSetRequest,
  type HealthHabitSchedule,
  type HealthHabitUpdateRequest,
  type HealthHabitsResponse,
  type HealthWeekdayKey,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { isIsoDate, resolveOwnerToday } from './health-date';
import { scheduledOn } from './health-habits.logic';

interface HealthMeta {
  ip?: string;
  userAgent?: string;
}

function normalizeSchedule(schedule: HealthHabitSchedule): {
  mode: 'daily' | 'weekdays';
  days: HealthWeekdayKey[];
} {
  if (schedule === 'daily') return { mode: 'daily', days: [] };
  const selected = new Set(schedule);
  const days = HEALTH_WEEKDAY_KEYS.filter((key) => selected.has(key));
  if (!days.length) {
    throw new BadRequestException({
      code: 'HEALTH_HABIT_SCHEDULE_EMPTY',
      message: 'Выберите хотя бы один день недели',
    });
  }
  return { mode: 'weekdays', days };
}

function scheduleFromRow(row: HabitRecord): HealthHabitSchedule {
  if (row.scheduleMode !== 'weekdays') return 'daily';
  const selected = new Set(row.scheduleDays || []);
  const days = HEALTH_WEEKDAY_KEYS.filter((key) => selected.has(key));
  return days.length ? days : 'daily';
}

function toIcon(value: string): HealthHabitIcon {
  return (HEALTH_HABIT_ICONS as readonly string[]).includes(value)
    ? (value as HealthHabitIcon)
    : 'walk';
}

function toColor(value: string): HealthHabitColor {
  return (HEALTH_HABIT_COLORS as readonly string[]).includes(value)
    ? (value as HealthHabitColor)
    : 'mint';
}

function toContract(row: HabitRecord, logs: string[]): HealthHabit {
  return {
    id: row.id,
    name: row.name,
    icon: toIcon(row.icon),
    color: toColor(row.color),
    schedule: scheduleFromRow(row),
    startDate: row.startedOn,
    note: row.note ?? '',
    archivedAt: row.archivedAt?.toISOString() ?? null,
    logs,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function rethrowUnique(error: unknown): never {
  const candidate =
    typeof error === 'object' && error !== null
      ? (error as { code?: string; cause?: { code?: string } })
      : null;
  if (candidate?.code === '23505' || candidate?.cause?.code === '23505') {
    throw new ConflictException({
      code: 'CONFLICT',
      message: 'Привычка с таким названием уже существует',
    });
  }
  throw error;
}

@Injectable()
export class HealthHabitsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  private async loadLogs(
    executor: DbExecutor,
    userId: string,
    habitIds: string[],
  ): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (!habitIds.length) return result;
    const rows = await executor
      .select({ habitId: healthHabitLogs.habitId, logDate: healthHabitLogs.logDate })
      .from(healthHabitLogs)
      .where(and(eq(healthHabitLogs.userId, userId), inArray(healthHabitLogs.habitId, habitIds)))
      .orderBy(asc(healthHabitLogs.logDate));
    rows.forEach((row) => {
      const list = result.get(row.habitId) || [];
      if (!list.includes(row.logDate)) list.push(row.logDate);
      result.set(row.habitId, list);
    });
    return result;
  }

  async list(userId: string, query: HealthHabitListQuery): Promise<HealthHabitsResponse> {
    const conditions = [eq(habits.userId, userId)];
    if (!query.includeArchived) conditions.push(isNull(habits.archivedAt));
    const rows = await this.db
      .select()
      .from(habits)
      .where(and(...conditions))
      .orderBy(desc(habits.startedOn), asc(habits.name));
    const logs = await this.loadLogs(
      this.db,
      userId,
      rows.map((row) => row.id),
    );
    return { data: rows.map((row) => toContract(row, logs.get(row.id) || [])) };
  }

  async create(
    userId: string,
    input: HealthHabitCreateRequest,
    meta: HealthMeta,
  ): Promise<HealthHabit> {
    const schedule = normalizeSchedule(input.schedule);
    try {
      return await this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(habits)
          .values({
            userId,
            name: input.name,
            startedOn: input.startDate,
            icon: input.icon,
            color: input.color,
            scheduleMode: schedule.mode,
            scheduleDays: schedule.days,
            note: input.note?.trim() || null,
          })
          .returning();
        if (!created) throw new Error('Failed to create habit');

        await this.audit.log(
          {
            userId,
            action: 'health.habit_created',
            entityType: 'health_habit',
            entityId: created.id,
            after: {
              name: created.name,
              startedOn: created.startedOn,
              icon: created.icon,
              color: created.color,
              schedule: scheduleFromRow(created),
              note: created.note,
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
        return toContract(created, []);
      });
    } catch (error) {
      return rethrowUnique(error);
    }
  }

  async update(
    userId: string,
    id: string,
    input: HealthHabitUpdateRequest,
    meta: HealthMeta,
  ): Promise<HealthHabit> {
    const schedule = input.schedule ? normalizeSchedule(input.schedule) : null;
    try {
      return await this.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(habits)
          .where(and(eq(habits.id, id), eq(habits.userId, userId)))
          .limit(1);
        if (!existing) {
          throw new NotFoundException({ code: 'NOT_FOUND', message: 'Привычка не найдена' });
        }

        let archivedAt = existing.archivedAt;
        if (input.archived === true) archivedAt = existing.archivedAt ?? new Date();
        else if (input.archived === false) archivedAt = null;
        const note =
          input.note === undefined ? existing.note : input.note?.trim() ? input.note.trim() : null;

        const [updated] = await tx
          .update(habits)
          .set({
            name: input.name ?? existing.name,
            startedOn: input.startDate ?? existing.startedOn,
            icon: input.icon ?? existing.icon,
            color: input.color ?? existing.color,
            scheduleMode: schedule?.mode ?? existing.scheduleMode,
            scheduleDays: schedule?.days ?? existing.scheduleDays,
            note,
            archivedAt,
            updatedAt: new Date(),
          })
          .where(and(eq(habits.id, id), eq(habits.userId, userId)))
          .returning();
        if (!updated) throw new Error('Failed to update habit');

        const action =
          existing.archivedAt === null && archivedAt !== null
            ? 'health.habit_archived'
            : existing.archivedAt !== null && archivedAt === null
              ? 'health.habit_restored'
              : 'health.habit_updated';

        await this.audit.log(
          {
            userId,
            action,
            entityType: 'health_habit',
            entityId: id,
            before: {
              name: existing.name,
              startedOn: existing.startedOn,
              icon: existing.icon,
              color: existing.color,
              schedule: scheduleFromRow(existing),
              note: existing.note,
              archivedAt: existing.archivedAt?.toISOString() ?? null,
            },
            after: {
              name: updated.name,
              startedOn: updated.startedOn,
              icon: updated.icon,
              color: updated.color,
              schedule: scheduleFromRow(updated),
              note: updated.note,
              archivedAt: updated.archivedAt?.toISOString() ?? null,
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
        const logs = await this.loadLogs(tx, userId, [id]);
        return toContract(updated, logs.get(id) || []);
      });
    } catch (error) {
      return rethrowUnique(error);
    }
  }

  async setLog(
    userId: string,
    id: string,
    date: string,
    input: HealthHabitLogSetRequest,
    meta: HealthMeta,
  ): Promise<HealthHabit> {
    if (!isIsoDate(date)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Некорректная дата' });
    }
    const { today } = await resolveOwnerToday(this.db, userId);
    if (date > today) {
      throw new BadRequestException({
        code: 'HEALTH_HABIT_FUTURE_DATE',
        message: 'Нельзя отметить привычку на будущую дату',
      });
    }

    const [existing] = await this.db
      .select()
      .from(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, userId)))
      .limit(1);
    if (!existing) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Привычка не найдена' });
    }
    if (existing.archivedAt) {
      throw new BadRequestException({
        code: 'HEALTH_HABIT_ARCHIVED',
        message: 'Привычка в архиве',
      });
    }
    if (
      !scheduledOn({ startDate: existing.startedOn, schedule: scheduleFromRow(existing) }, date)
    ) {
      throw new BadRequestException({
        code: 'HEALTH_HABIT_NOT_SCHEDULED',
        message: 'Привычка не запланирована на эту дату',
      });
    }

    await this.db.transaction(async (tx) => {
      if (input.done) {
        const inserted = await tx
          .insert(healthHabitLogs)
          .values({ habitId: id, userId, logDate: date })
          .onConflictDoNothing()
          .returning();
        if (inserted.length) {
          await this.audit.log(
            {
              userId,
              action: 'health.habit_logged',
              entityType: 'health_habit',
              entityId: id,
              after: { date },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
            { executor: tx, strict: true },
          );
        }
      } else {
        const removed = await tx
          .delete(healthHabitLogs)
          .where(
            and(
              eq(healthHabitLogs.habitId, id),
              eq(healthHabitLogs.userId, userId),
              eq(healthHabitLogs.logDate, date),
            ),
          )
          .returning();
        if (removed.length) {
          await this.audit.log(
            {
              userId,
              action: 'health.habit_unlogged',
              entityType: 'health_habit',
              entityId: id,
              before: { date },
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
            { executor: tx, strict: true },
          );
        }
      }
    });

    const logs = await this.loadLogs(this.db, userId, [id]);
    const [fresh] = await this.db
      .select()
      .from(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, userId)))
      .limit(1);
    if (!fresh) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Привычка не найдена' });
    }
    return toContract(fresh, logs.get(id) || []);
  }
}
