import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  healthMealPlanEntries,
  healthMeasurements,
  healthWorkoutDays,
  settings as settingsTable,
  type Database,
} from '@nexter/db';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../shared/audit/audit.service';
import { HealthCatalogService } from './health-catalog.service';
import { isoDateInTimeZone } from './health-date';
import { HealthMeasurementsService } from './health-measurements.service';
import { HealthNutritionService } from './health-nutrition.service';
import { HealthWorkoutsService } from './health-workouts.service';

function isSqlExpression(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !(value instanceof Date);
}

function errorResponse(error: unknown): unknown {
  return error instanceof Error && 'getResponse' in error
    ? (error as { getResponse: () => unknown }).getResponse()
    : undefined;
}

const userId = '11111111-1111-4111-8111-111111111111';
const meta = { ip: '127.0.0.1', userAgent: 'health-guards-spec' };

function measurementRow(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-12-25T10:00:00.000Z');
  return {
    id: 'm1',
    userId,
    measuredOn: '2026-01-10',
    weightKg: '83.40',
    sleepHours: '7.40',
    waistCm: '90.50',
    chestCm: null,
    hipsCm: null,
    armCm: null,
    note: 'Утро',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function measurementService(existing: Record<string, unknown> | null) {
  const tx = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (existing ? [existing] : []),
        }),
      }),
    }),
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        const insertCall: {
          values: Record<string, unknown>;
          config?: { target?: unknown; set?: Record<string, unknown> };
        } = { values };
        insertCalls.push(insertCall);
        const returningRow = (override?: Record<string, unknown>) => {
          if (existing && override) {
            const merged: Record<string, unknown> = { ...existing };
            for (const [key, value] of Object.entries(override)) {
              if (isSqlExpression(value)) continue;
              merged[key] = value;
            }
            return merged;
          }
          if (existing) return existing;
          return measurementRow({ ...values, userId, measuredOn: '2026-01-10' });
        };
        return {
          onConflictDoUpdate: (config: { target?: unknown; set?: Record<string, unknown> }) => {
            insertCall.config = config;
            return { returning: async () => [returningRow(config.set)] };
          },
          returning: async () => [returningRow()],
        };
      },
    }),
  };
  const insertCalls: Array<{
    values: Record<string, unknown>;
    config?: { target?: unknown; set?: Record<string, unknown> };
  }> = [];
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ timezone: 'Europe/Minsk' }],
        }),
      }),
    }),
    transaction: async <T>(fn: (executor: typeof tx) => Promise<T>): Promise<T> => fn(tx),
  } as unknown as Database;
  const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;
  const service = new HealthMeasurementsService(db, audit);
  return { service, insertCalls, audit };
}

describe('HealthMeasurementsService write semantics', () => {
  it('PUT upserts through onConflictDoUpdate on (user_id, measured_on) with omitted fields cleared on insert', async () => {
    const { service, insertCalls, audit } = measurementService(null);

    const result = await service.upsert(userId, '2026-01-10', { weightKg: 83.4 }, meta);

    expect(result).toMatchObject({ date: '2026-01-10', weightKg: 83.4, sleepHours: null });
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0]!.values).toMatchObject({
      userId,
      measuredOn: '2026-01-10',
      weightKg: '83.40',
      sleepHours: null,
      waistCm: null,
      note: null,
    });
    expect(insertCalls[0]!.config?.target).toEqual([
      healthMeasurements.userId,
      healthMeasurements.measuredOn,
    ]);
    // Omitted optional fields reference the existing column in the conflict update.
    const set = insertCalls[0]!.config!.set!;
    expect(set.weightKg).toBe('83.40');
    expect(isSqlExpression(set.sleepHours)).toBe(true);
    expect(isSqlExpression(set.waistCm)).toBe(true);
    expect(isSqlExpression(set.note)).toBe(true);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'health.measurement_created' }),
      expect.objectContaining({ strict: true }),
    );
  });

  it('same-date PATCH updates an existing row, clears explicit null and keeps omitted fields', async () => {
    const existing = measurementRow();
    const { service, insertCalls, audit } = measurementService(existing);

    const result = await service.update(
      userId,
      '2026-01-10',
      { weightKg: 83.2, waistCm: null },
      meta,
    );

    expect(result).toMatchObject({
      date: '2026-01-10',
      weightKg: 83.2,
      sleepHours: 7.4,
      waistCm: null,
      note: 'Утро',
    });
    expect(insertCalls).toHaveLength(1);
    expect(insertCalls[0]!.config).toBeDefined();
    const set = insertCalls[0]!.config!.set!;
    expect(set.weightKg).toBe('83.20');
    expect(set.waistCm).toBeNull();
    expect(isSqlExpression(set.sleepHours)).toBe(true);
    expect(isSqlExpression(set.note)).toBe(true);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'health.measurement_updated' }),
      expect.objectContaining({ strict: true }),
    );
  });

  it('same-date PATCH on a missing row returns 404 HEALTH_MEASUREMENT_NOT_FOUND without inserting', async () => {
    const { service, insertCalls, audit } = measurementService(null);

    const error = await service
      .update(userId, '2026-01-10', { weightKg: 83.2 }, meta)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(NotFoundException);
    expect(errorResponse(error)).toMatchObject({ code: 'HEALTH_MEASUREMENT_NOT_FOUND' });
    expect(insertCalls).toHaveLength(0);
    expect(audit.log).not.toHaveBeenCalled();
  });
});

function workoutService(status: 'planned' | 'done' | 'skipped') {
  const stored = {
    id: 'w1',
    userId,
    workoutDate: '2026-12-21',
    presetId: 'workout-03',
    status,
    isLight: false,
    itemsDone: {},
    salt: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const queries: string[] = [];
  const transaction = vi.fn(async () => {
    throw new Error('unexpected workout write');
  });
  const db = {
    select: () => ({
      from: (table: unknown) => {
        if (table === settingsTable) {
          queries.push('settings');
          return {
            where: () => ({ limit: async () => [{ timezone: 'Europe/Minsk' }] }),
          };
        }
        if (table === healthWorkoutDays) {
          queries.push('workoutDays');
          return {
            where: () => ({ limit: async () => [stored] }),
          };
        }
        throw new Error('unexpected table');
      },
    }),
    transaction,
  } as unknown as Database;
  const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;
  const service = new HealthWorkoutsService(db, audit, new HealthCatalogService());
  return { service, audit, transaction, queries };
}

describe('HealthWorkoutsService locks', () => {
  for (const status of ['done', 'skipped'] as const) {
    it(`rejects rerollDay and setPreset when the stored day is ${status}`, async () => {
      const { service, audit, transaction } = workoutService(status);

      const reroll = await service
        .rerollDay(userId, '2026-12-21', meta)
        .catch((caught: unknown) => caught);
      expect(reroll).toBeInstanceOf(ConflictException);
      expect(errorResponse(reroll)).toMatchObject({ code: 'HEALTH_WORKOUT_LOCKED' });

      const preset = await service
        .setPreset(userId, '2026-12-21', { presetId: 'workout-04' }, meta)
        .catch((caught: unknown) => caught);
      expect(preset).toBeInstanceOf(ConflictException);
      expect(errorResponse(preset)).toMatchObject({ code: 'HEALTH_WORKOUT_LOCKED' });

      expect(transaction).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });
  }

  it('rejects toggling an item on a future day before resolving the day', async () => {
    const { service, audit, transaction, queries } = workoutService('planned');
    const tomorrow = new Date(Date.now() + 2 * 86_400_000);
    const future = isoDateInTimeZone(tomorrow, 'Europe/Minsk');

    const error = await service
      .toggleItem(userId, future, 'workout-03-01', { done: true }, meta)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BadRequestException);
    expect(errorResponse(error)).toMatchObject({ code: 'HEALTH_WORKOUT_FUTURE_DATE' });
    expect(queries).toEqual(['settings']);
    expect(transaction).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });
});

function nutritionService(status: 'planned' | 'done' | 'skipped') {
  const dayRows = [
    {
      planDate: '2026-12-20',
      slot: 'breakfast',
      recipeId: 'recipe-001',
      status,
      daySalt: 0,
      slotSalt: 0,
    },
  ];
  let mealSelects = 0;
  const transaction = vi.fn(async () => {
    throw new Error('unexpected nutrition write');
  });
  const db = {
    select: () => ({
      from: (table: unknown) => {
        if (table !== healthMealPlanEntries) throw new Error('unexpected table');
        const call = mealSelects;
        mealSelects += 1;
        return {
          where: () => {
            const rows = call === 0 ? dayRows : [];
            const promise = Promise.resolve(rows) as Promise<unknown[]> & {
              orderBy: () => Promise<unknown[]>;
            };
            promise.orderBy = async () => [];
            return promise;
          },
        };
      },
    }),
    transaction,
  } as unknown as Database;
  const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;
  const service = new HealthNutritionService(db, audit, new HealthCatalogService());
  return { service, audit, transaction };
}

describe('HealthNutritionService locks', () => {
  for (const status of ['done', 'skipped'] as const) {
    it(`rejects day and slot rerolls when the slot is ${status}`, async () => {
      const day = nutritionService(status);
      const dayError = await day.service
        .rerollDay(userId, '2026-12-20', meta)
        .catch((caught: unknown) => caught);
      expect(dayError).toBeInstanceOf(ConflictException);
      expect(errorResponse(dayError)).toMatchObject({
        code: 'HEALTH_MEAL_LOCKED',
        message: 'Приём пищи уже отмечен — изменение недоступно',
      });
      expect(day.transaction).not.toHaveBeenCalled();
      expect(day.audit.log).not.toHaveBeenCalled();

      const slot = nutritionService(status);
      const slotError = await slot.service
        .rerollSlot(userId, '2026-12-20', 'breakfast', meta)
        .catch((caught: unknown) => caught);
      expect(slotError).toBeInstanceOf(ConflictException);
      expect(errorResponse(slotError)).toMatchObject({
        code: 'HEALTH_MEAL_LOCKED',
        message: 'Приём пищи уже отмечен — изменение недоступно',
      });
      expect(slot.transaction).not.toHaveBeenCalled();
      expect(slot.audit.log).not.toHaveBeenCalled();
    });
  }
});
