import type { HealthHabitSchedule, HealthWeekdayKey } from '@nexter/contracts';
import { WEEKDAY_KEYS, WEEKDAY_SHORT_RU, addDays, dayList } from './health-dates';

export interface HabitLike {
  startDate: string;
  schedule: HealthHabitSchedule;
  logs: readonly string[];
}

export type HabitDayState = 'done' | 'missed' | 'off';

export function scheduledOn(
  habit: Pick<HabitLike, 'startDate' | 'schedule'>,
  iso: string,
): boolean {
  if (!iso || iso < habit.startDate) return false;
  if (habit.schedule === 'daily') return true;
  return habit.schedule.includes(weekdayKeyOf(iso));
}

function weekdayKeyOf(iso: string): HealthWeekdayKey {
  const date = new Date(`${iso}T00:00:00`);
  const dow = Number.isNaN(date.getTime()) ? 0 : date.getDay();
  return (['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const)[dow] ?? 'mon';
}

export function logSet(logs: readonly string[]): ReadonlySet<string> {
  return new Set(logs);
}

/** Consecutive scheduled days up to today (or the most recent scheduled day before it). */
export function currentStreak(habit: HabitLike, today: string): number {
  const done = logSet(habit.logs);
  let cursor = today;
  let count = 0;
  if (scheduledOn(habit, today)) {
    if (!done.has(today)) return 0;
    count = 1;
    cursor = addDays(today, -1);
  } else {
    cursor = addDays(today, -1);
  }

  let guard = 0;
  while (cursor >= habit.startDate && guard < 2000) {
    guard += 1;
    if (!scheduledOn(habit, cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (!done.has(cursor)) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function bestStreak(habit: HabitLike, today: string): number {
  const done = logSet(habit.logs);
  let best = 0;
  let run = 0;
  let guard = 0;
  let cursor = habit.startDate;
  while (cursor <= today && guard < 2000) {
    if (scheduledOn(habit, cursor)) {
      if (done.has(cursor)) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return best;
}

export function habitDayState(habit: HabitLike, iso: string): HabitDayState {
  if (habit.logs.includes(iso)) return 'done';
  return scheduledOn(habit, iso) ? 'missed' : 'off';
}

export function scheduleLabel(schedule: HealthHabitSchedule): string {
  if (schedule === 'daily' || schedule.length >= 7) return 'Ежедневно';
  return WEEKDAY_KEYS.filter((key) => schedule.includes(key))
    .map((key) => WEEKDAY_SHORT_RU[key])
    .join(', ');
}

export function scheduleSortKeys(days: readonly HealthWeekdayKey[]): HealthWeekdayKey[] {
  return WEEKDAY_KEYS.filter((key) => days.includes(key));
}

export function lastNDays(today: string, count: number): string[] {
  return dayList(addDays(today, -(count - 1)), today);
}

export function historyDays(today: string, count = 30): string[] {
  return lastNDays(today, count);
}

export function adherenceFor(habits: readonly HabitLike[], days: readonly string[]): number {
  const rates: number[] = [];
  habits.forEach((habit) => {
    const scheduled = days.filter((day) => scheduledOn(habit, day));
    if (!scheduled.length) return;
    const done = scheduled.filter((day) => habit.logs.includes(day)).length;
    rates.push((done / scheduled.length) * 100);
  });
  if (!rates.length) return 0;
  return Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length);
}

export function todayProgress(
  habits: readonly HabitLike[],
  today: string,
): { scheduled: number; done: number; pct: number } {
  const scheduled = habits.filter((habit) => scheduledOn(habit, today));
  const done = scheduled.filter((habit) => habit.logs.includes(today)).length;
  const pct = scheduled.length ? Math.round((done / scheduled.length) * 100) : 0;
  return { scheduled: scheduled.length, done, pct };
}
