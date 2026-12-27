import { fmtDateRange, fmtDayLongYear } from './health-dates';

/** Measurements table is always shown newest-first, regardless of period. */
export function measurementsNewestFirst<T extends { date: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date));
}

/** Short statistics range label; includes years when the range crosses a year boundary. */
export function statsRangeLabel(range: { start: string; end: string }): string {
  return fmtDateRange(range.start, range.end);
}

/** Coverage note with the full data-start date, e.g. «Данные с 20 декабря 2026». */
export function statsDataNote(range: {
  start: string;
  end: string;
  dataStart: string | null;
  truncated: boolean;
}): string | null {
  if (!range.truncated || !range.dataStart) return null;
  return `Данные с ${fmtDayLongYear(range.dataStart)}`;
}
