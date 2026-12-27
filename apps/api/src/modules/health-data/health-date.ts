import { HEALTH_WEEKDAY_KEYS, type HealthWeekdayKey } from '@nexter/contracts';
import {
  daysBetweenIso,
  isoDateInTimeZone,
  resolveOwnerTimezone,
  shiftIsoDate,
} from '../accounting/report-period';
import type { Database } from '@nexter/db';

export { daysBetweenIso, isoDateInTimeZone, resolveOwnerTimezone, shiftIsoDate };

export function addDays(iso: string, delta: number): string {
  return shiftIsoDate(iso, delta);
}

export function weekdayNumber(iso: string): number {
  return new Date(`${iso}T00:00:00.000Z`).getUTCDay();
}

export function weekdayKey(iso: string): HealthWeekdayKey {
  return HEALTH_WEEKDAY_KEYS[(weekdayNumber(iso) + 6) % 7] as HealthWeekdayKey;
}

export function dayList(start: string, end: string, maxDays = 10_000): string[] {
  const out: string[] = [];
  let current = start;
  let guard = 0;
  while (current <= end && guard < maxDays) {
    out.push(current);
    current = addDays(current, 1);
    guard += 1;
  }
  return out;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function resolveOwnerToday(
  db: Database,
  userId: string,
  now = new Date(),
): Promise<{ today: string; timezone: string }> {
  const timezone = await resolveOwnerTimezone(db, userId);
  return { today: isoDateInTimeZone(now, timezone), timezone };
}

export function nowIso(): string {
  return new Date().toISOString();
}
