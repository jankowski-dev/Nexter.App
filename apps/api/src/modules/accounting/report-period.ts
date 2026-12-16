import { BadRequestException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { settings as settingsTable, type Database } from '@nexter/db';

const DEFAULT_TIMEZONE = 'Europe/Minsk';
const MAX_RANGE_DAYS = 3_660;

export interface ResolvedReportPeriod {
  from: string | null;
  to: string | null;
  timezone: string;
  fromInstant: Date | null;
  toInstantExclusive: Date | null;
}

export type StatisticsPresetKey = 'day' | 'week' | 'month' | 'ytd' | 'year' | 'all';

export interface StatisticsPeriodBounds {
  from: string | null;
  to: string | null;
  prev: { from: string; to: string } | null;
}

export function isoDateInTimeZone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function shiftIsoDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetweenIso(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000,
  );
}

export function shiftYearClamped(value: string, years: number): string {
  const [year, month, day] = value.split('-').map(Number);
  const targetYear = (year ?? 1970) + years;
  const targetMonth = month ?? 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day ?? 1, maxDay);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function statisticsPresetBounds(
  preset: StatisticsPresetKey,
  timezone: string,
  now = new Date(),
): StatisticsPeriodBounds {
  const today = isoDateInTimeZone(now, timezone);
  const year = Number(today.slice(0, 4));

  if (preset === 'day') {
    return {
      from: today,
      to: today,
      prev: { from: shiftIsoDate(today, -1), to: shiftIsoDate(today, -1) },
    };
  }
  if (preset === 'week') {
    const from = shiftIsoDate(today, -6);
    return {
      from,
      to: today,
      prev: { from: shiftIsoDate(from, -7), to: shiftIsoDate(from, -1) },
    };
  }
  if (preset === 'month') {
    const from = shiftIsoDate(today, -29);
    return {
      from,
      to: today,
      prev: { from: shiftIsoDate(from, -30), to: shiftIsoDate(from, -1) },
    };
  }
  if (preset === 'ytd') {
    return {
      from: `${year}-01-01`,
      to: today,
      prev: { from: `${year - 1}-01-01`, to: shiftYearClamped(today, -1) },
    };
  }
  if (preset === 'year') {
    const from = shiftIsoDate(today, -364);
    return {
      from,
      to: today,
      prev: { from: shiftIsoDate(from, -365), to: shiftIsoDate(from, -1) },
    };
  }
  return { from: null, to: today, prev: null };
}

export async function resolveOwnerTimezone(db: Database, userId: string): Promise<string> {
  const [settingsRow] = await db
    .select({ timezone: settingsTable.timezone })
    .from(settingsTable)
    .where(eq(settingsTable.userId, userId))
    .limit(1);
  return resolveTimezone(settingsRow?.timezone);
}

export function resolveTimezone(value: string | null | undefined): string {
  const candidate = value ?? DEFAULT_TIMEZONE;

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format();
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function isValidDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function resolveReportPeriod(
  db: Database,
  userId: string,
  from?: string,
  to?: string,
  options: { allowLongRange?: boolean } = {},
): Promise<ResolvedReportPeriod> {
  const [settingsRow] = await db
    .select({ timezone: settingsTable.timezone })
    .from(settingsTable)
    .where(eq(settingsTable.userId, userId))
    .limit(1);
  const timezone = resolveTimezone(settingsRow?.timezone);

  if ((from && !isValidDate(from)) || (to && !isValidDate(to))) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Invalid report date',
    });
  }

  if (from && to && from > to) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Report start date must not be after the end date',
    });
  }

  if (from && to) {
    const rangeDays =
      (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000;

    if (!options.allowLongRange && rangeDays > MAX_RANGE_DAYS) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Report period is too long',
      });
    }
  }

  if (!from && !to) {
    return {
      from: null,
      to: null,
      timezone,
      fromInstant: null,
      toInstantExclusive: null,
    };
  }

  const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
  const result = await db.execute(sql`
    select
      (${from ?? null}::date at time zone ${timezoneLiteral}) as from_ts,
      ((${to ?? null}::date + interval '1 day') at time zone ${timezoneLiteral}) as to_ts
  `);
  const row = result.rows[0] as
    { from_ts: Date | string | null; to_ts: Date | string | null } | undefined;

  return {
    from: from ?? null,
    to: to ?? null,
    timezone,
    fromInstant: row?.from_ts ? new Date(row.from_ts) : null,
    toInstantExclusive: row?.to_ts ? new Date(row.to_ts) : null,
  };
}
