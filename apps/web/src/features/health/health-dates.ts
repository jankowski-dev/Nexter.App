import type { HealthWeekdayKey } from '@nexter/contracts';

export const WEEKDAY_KEYS: readonly HealthWeekdayKey[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
];

export const WEEKDAY_SHORT_RU: Readonly<Record<HealthWeekdayKey, string>> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};

const WEEKDAY_FULL_BY_DOW = [
  'воскресенье',
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
] as const;

const WEEKDAY_KEY_BY_DOW: readonly HealthWeekdayKey[] = [
  'sun',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
];

const MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
] as const;

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface IsoParts {
  y: number;
  m: number;
  d: number;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function parseIsoDate(value: string): IsoParts | null {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() + 1 !== m || probe.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d };
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function isoFromParts(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** Local calendar date (owner timezone) as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return isoFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function dateFromIso(iso: string): Date {
  const parts = parseIsoDate(iso);
  if (!parts) return new Date(NaN);
  return new Date(parts.y, parts.m - 1, parts.d);
}

export function partsOf(iso: string): IsoParts {
  const parsed = parseIsoDate(iso);
  if (parsed) return parsed;
  const fallback = todayIso();
  const fallbackParts = parseIsoDate(fallback);
  return fallbackParts ?? { y: 1970, m: 1, d: 1 };
}

export function addDays(iso: string, delta: number): string {
  const date = dateFromIso(iso);
  if (Number.isNaN(date.getTime())) return iso;
  date.setDate(date.getDate() + delta);
  return isoFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** 0 = Sunday … 6 = Saturday (same as JS getDay and catalog weeklyPattern). */
export function dow(iso: string): number {
  const date = dateFromIso(iso);
  return Number.isNaN(date.getTime()) ? 0 : date.getDay();
}

export function weekdayKey(iso: string): HealthWeekdayKey {
  return WEEKDAY_KEY_BY_DOW[dow(iso)] ?? 'mon';
}

export function weekdayShort(iso: string): string {
  return WEEKDAY_SHORT_RU[weekdayKey(iso)];
}

export function weekdayFull(iso: string): string {
  return WEEKDAY_FULL_BY_DOW[dow(iso)] ?? '';
}

export function weekStartMonday(iso: string): string {
  const offset = (dow(iso) + 6) % 7;
  return addDays(iso, -offset);
}

export function weekDays(iso: string): string[] {
  const monday = weekStartMonday(iso);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = dateFromIso(fromIso);
  const to = dateFromIso(toIso);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function dayList(startIso: string, endIso: string, maxDays = 800): string[] {
  const out: string[] = [];
  let cursor = startIso;
  let guard = 0;
  while (cursor <= endIso && guard < maxDays) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}

export function fmtDayMonth(iso: string): string {
  const parts = partsOf(iso);
  return `${parts.d} ${MONTHS_GEN[parts.m - 1] ?? ''}`.trim();
}

export function fmtDayShort(iso: string): string {
  const parts = partsOf(iso);
  return `${parts.d} ${MONTHS_SHORT[parts.m - 1] ?? ''}`.trim();
}

export function fmtDayLongYear(iso: string): string {
  const parts = partsOf(iso);
  return `${parts.d} ${MONTHS_GEN[parts.m - 1] ?? ''} ${parts.y}`.trim();
}

/** Short range label; adds years only when the range crosses a calendar year. */
export function fmtDateRange(startIso: string, endIso: string): string {
  const start = partsOf(startIso);
  const end = partsOf(endIso);
  if (start.y !== end.y) {
    return `${fmtDayShort(startIso)} ${start.y} — ${fmtDayShort(endIso)} ${end.y}`;
  }
  return `${fmtDayShort(startIso)} — ${fmtDayShort(endIso)}`;
}

export function fmtMonthShort(iso: string): string {
  return MONTHS_SHORT[partsOf(iso).m - 1] ?? '';
}

export function fmtDateDots(iso: string): string {
  if (!parseIsoDate(iso)) return '—';
  const parts = partsOf(iso);
  return `${pad2(parts.d)}.${pad2(parts.m)}.${parts.y}`;
}
