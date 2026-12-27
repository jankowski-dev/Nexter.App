import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { healthMeasurements, type HealthMeasurementRecord, type Database } from '@nexter/db';
import type {
  HealthMeasurement,
  HealthMeasurementListQuery,
  HealthMeasurementUpdateRequest,
  HealthMeasurementUpsertRequest,
  HealthMeasurementsResponse,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { isIsoDate, resolveOwnerToday } from './health-date';

interface HealthMeta {
  ip?: string;
  userAgent?: string;
}

function decimal(value: number | null | undefined): string | null {
  if (value == null) return null;
  return value.toFixed(2);
}

function toNumber(value: string | null): number | null {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : null;
}

function toContract(row: HealthMeasurementRecord): HealthMeasurement {
  return {
    date: row.measuredOn,
    weightKg: toNumber(row.weightKg) ?? 0,
    sleepHours: toNumber(row.sleepHours),
    waistCm: toNumber(row.waistCm),
    chestCm: toNumber(row.chestCm),
    hipsCm: toNumber(row.hipsCm),
    armCm: toNumber(row.armCm),
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function assertDate(date: string): void {
  if (!isIsoDate(date)) {
    throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Некорректная дата' });
  }
}

function optionalUpdateSet(input: {
  sleepHours?: number | null;
  waistCm?: number | null;
  chestCm?: number | null;
  hipsCm?: number | null;
  armCm?: number | null;
  note?: string | null;
}) {
  return {
    sleepHours:
      input.sleepHours === undefined
        ? sql`${healthMeasurements.sleepHours}`
        : decimal(input.sleepHours),
    waistCm:
      input.waistCm === undefined ? sql`${healthMeasurements.waistCm}` : decimal(input.waistCm),
    chestCm:
      input.chestCm === undefined ? sql`${healthMeasurements.chestCm}` : decimal(input.chestCm),
    hipsCm: input.hipsCm === undefined ? sql`${healthMeasurements.hipsCm}` : decimal(input.hipsCm),
    armCm: input.armCm === undefined ? sql`${healthMeasurements.armCm}` : decimal(input.armCm),
    note:
      input.note === undefined
        ? sql`${healthMeasurements.note}`
        : input.note?.trim()
          ? input.note.trim()
          : null,
  };
}

function assignOptional(
  input: {
    sleepHours?: number | null;
    waistCm?: number | null;
    chestCm?: number | null;
    hipsCm?: number | null;
    armCm?: number | null;
    note?: string | null;
  },
  fallback: Pick<
    HealthMeasurementRecord,
    'sleepHours' | 'waistCm' | 'chestCm' | 'hipsCm' | 'armCm' | 'note'
  > | null,
) {
  return {
    sleepHours:
      input.sleepHours === undefined ? (fallback?.sleepHours ?? null) : decimal(input.sleepHours),
    waistCm: input.waistCm === undefined ? (fallback?.waistCm ?? null) : decimal(input.waistCm),
    chestCm: input.chestCm === undefined ? (fallback?.chestCm ?? null) : decimal(input.chestCm),
    hipsCm: input.hipsCm === undefined ? (fallback?.hipsCm ?? null) : decimal(input.hipsCm),
    armCm: input.armCm === undefined ? (fallback?.armCm ?? null) : decimal(input.armCm),
    note:
      input.note === undefined
        ? (fallback?.note ?? null)
        : input.note?.trim()
          ? input.note.trim()
          : null,
  };
}

@Injectable()
export class HealthMeasurementsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(
    userId: string,
    query: HealthMeasurementListQuery,
  ): Promise<HealthMeasurementsResponse> {
    const conditions = [eq(healthMeasurements.userId, userId)];
    if (query.from) conditions.push(gte(healthMeasurements.measuredOn, query.from));
    if (query.to) conditions.push(lte(healthMeasurements.measuredOn, query.to));
    const rows = await this.db
      .select()
      .from(healthMeasurements)
      .where(and(...conditions))
      .orderBy(asc(healthMeasurements.measuredOn));
    return { data: rows.map(toContract) };
  }

  private async saveAt(
    userId: string,
    date: string,
    input: HealthMeasurementUpsertRequest,
    meta: HealthMeta,
    options: { requireExisting?: boolean } = {},
  ): Promise<HealthMeasurement> {
    const { today } = await resolveOwnerToday(this.db, userId);
    if (date > today) {
      throw new BadRequestException({
        code: 'HEALTH_MEASUREMENT_FUTURE_DATE',
        message: 'Дата не может быть позже сегодняшней.',
      });
    }

    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(healthMeasurements)
        .where(and(eq(healthMeasurements.userId, userId), eq(healthMeasurements.measuredOn, date)))
        .limit(1);
      if (options.requireExisting && !existing) {
        throw new NotFoundException({
          code: 'HEALTH_MEASUREMENT_NOT_FOUND',
          message: 'Замер не найден',
        });
      }

      const now = new Date();
      const insertValues = {
        weightKg: decimal(input.weightKg) as string,
        ...assignOptional(input, null),
        updatedAt: now,
      };
      // Omitted optional fields keep the stored column value even when a concurrent
      // request inserts the same date between our read and the upsert.
      const updateValues = {
        weightKg: decimal(input.weightKg) as string,
        ...optionalUpdateSet(input),
        updatedAt: now,
      };
      const [row] = await tx
        .insert(healthMeasurements)
        .values({ userId, measuredOn: date, ...insertValues })
        .onConflictDoUpdate({
          target: [healthMeasurements.userId, healthMeasurements.measuredOn],
          set: updateValues,
        })
        .returning();
      if (!row) throw new Error('Failed to save measurement');
      const contract = toContract(row);
      await this.audit.log(
        {
          userId,
          action: existing ? 'health.measurement_updated' : 'health.measurement_created',
          entityType: 'health_measurement',
          entityId: row.id,
          before: existing ? toContract(existing) : undefined,
          after: contract,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return contract;
    });
  }

  async upsert(
    userId: string,
    date: string,
    input: HealthMeasurementUpsertRequest,
    meta: HealthMeta,
  ): Promise<HealthMeasurement> {
    assertDate(date);
    return this.saveAt(userId, date, input, meta);
  }

  async update(
    userId: string,
    originalDate: string,
    input: HealthMeasurementUpdateRequest,
    meta: HealthMeta,
  ): Promise<HealthMeasurement> {
    assertDate(originalDate);
    const targetDate = input.date ?? originalDate;
    assertDate(targetDate);
    if (targetDate === originalDate) {
      return this.saveAt(userId, originalDate, input, meta, { requireExisting: true });
    }

    const { today } = await resolveOwnerToday(this.db, userId);
    if (targetDate > today) {
      throw new BadRequestException({
        code: 'HEALTH_MEASUREMENT_FUTURE_DATE',
        message: 'Дата не может быть позже сегодняшней.',
      });
    }

    const [source] = await this.db
      .select()
      .from(healthMeasurements)
      .where(
        and(eq(healthMeasurements.userId, userId), eq(healthMeasurements.measuredOn, originalDate)),
      )
      .limit(1);
    if (!source) {
      throw new NotFoundException({
        code: 'HEALTH_MEASUREMENT_NOT_FOUND',
        message: 'Замер не найден',
      });
    }
    const [target] = await this.db
      .select()
      .from(healthMeasurements)
      .where(
        and(eq(healthMeasurements.userId, userId), eq(healthMeasurements.measuredOn, targetDate)),
      )
      .limit(1);

    const fallback = target ?? source;
    const optional = assignOptional(input, fallback);
    const values = {
      weightKg: decimal(input.weightKg) as string,
      ...optional,
      updatedAt: new Date(),
    };

    return this.db.transaction(async (tx) => {
      let row: HealthMeasurementRecord | undefined;
      if (target) {
        [row] = await tx
          .update(healthMeasurements)
          .set(values)
          .where(and(eq(healthMeasurements.id, target.id), eq(healthMeasurements.userId, userId)))
          .returning();
      } else {
        [row] = await tx
          .insert(healthMeasurements)
          .values({ userId, measuredOn: targetDate, ...values })
          .returning();
      }
      if (!row) throw new Error('Failed to move measurement');
      await tx
        .delete(healthMeasurements)
        .where(and(eq(healthMeasurements.id, source.id), eq(healthMeasurements.userId, userId)));
      const contract = toContract(row);
      await this.audit.log(
        {
          userId,
          action: 'health.measurement_moved',
          entityType: 'health_measurement',
          entityId: row.id,
          before: { ...toContract(source), id: source.id },
          after: contract,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return contract;
    });
  }
}
