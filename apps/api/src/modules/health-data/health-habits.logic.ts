import type { HealthHabit, HealthHabitSchedule } from '@nexter/contracts';
import { addDays, weekdayKey } from './health-date';

export interface HabitLike {
  startDate: string;
  schedule: HealthHabitSchedule;
  logs: readonly string[];
}

export function scheduledOn(
  habit: { startDate?: string; schedule: HealthHabitSchedule },
  iso: string,
): boolean {
  if (!habit) return false;
  if (habit.startDate && iso < habit.startDate) return false;
  if (habit.schedule === 'daily') return true;
  return Array.isArray(habit.schedule) && habit.schedule.includes(weekdayKey(iso));
}

function logSet(habit: HabitLike): Set<string> {
  return new Set(habit.logs || []);
}

export function currentStreak(habit: HabitLike, today: string): number {
  const logs = logSet(habit);
  if (scheduledOn(habit, today)) {
    if (!logs.has(today)) return 0;
    let date = today;
    let streak = 0;
    let guard = 0;
    while (scheduledOn(habit, date) && logs.has(date) && guard < 10_000) {
      streak += 1;
      date = addDays(date, -1);
      guard += 1;
    }
    return streak;
  }

  let date = addDays(today, -1);
  let guard = 0;
  while (date >= habit.startDate && !scheduledOn(habit, date) && guard < 30) {
    date = addDays(date, -1);
    guard += 1;
  }
  guard = 0;
  let streak = 0;
  while (date >= habit.startDate && scheduledOn(habit, date) && logs.has(date) && guard < 10_000) {
    streak += 1;
    date = addDays(date, -1);
    guard += 1;
  }
  return streak;
}

export function bestStreak(habit: HabitLike, today: string): number {
  const logs = logSet(habit);
  let date = habit.startDate && habit.startDate <= today ? habit.startDate : today;
  let best = 0;
  let current = 0;
  let guard = 0;
  while (date <= today && guard < 10_000) {
    if (scheduledOn(habit, date)) {
      if (logs.has(date)) {
        current += 1;
        if (current > best) best = current;
      } else {
        current = 0;
      }
    }
    date = addDays(date, 1);
    guard += 1;
  }
  return best;
}

export function adherenceFor(habits: ReadonlyArray<HabitLike>, days: readonly string[]): number {
  const rates: number[] = [];
  habits.forEach((habit) => {
    const scheduled = days.filter((date) => scheduledOn(habit, date));
    if (!scheduled.length) return;
    const logs = logSet(habit);
    const done = scheduled.filter((date) => logs.has(date)).length;
    rates.push((done / scheduled.length) * 100);
  });
  if (!rates.length) return 0;
  return Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length);
}

export function habitWithLogs(habit: HealthHabit): HabitLike {
  return { startDate: habit.startDate, schedule: habit.schedule, logs: habit.logs };
}
