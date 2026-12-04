import { Decimal } from 'decimal.js';
import type { FinanceAccountWithBalance, FinanceFxRate, Task } from '@nexter/contracts';

export type TaskLike = Pick<Task, 'status' | 'dueAt' | 'completedAt'>;
export type AquariumBand = 'empty' | 'rose' | 'sky' | 'teal' | 'emerald';

export interface TaskProgress {
  total: number;
  done: number;
  percent: number;
}

export function startOfToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

export function endOfToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
}

export function endOfTodayIso(now: Date = new Date()): string {
  return endOfToday(now).toISOString();
}

function timestamp(value: string | null): number | null {
  return value === null ? null : new Date(value).getTime();
}

function isToday(value: number | null, start: number, end: number): boolean {
  return value !== null && value >= start && value <= end;
}

export function isTaskInTodaySet(task: TaskLike, now: Date = new Date()): boolean {
  if (task.status === 'cancelled') return false;

  const start = startOfToday(now).getTime();
  const end = endOfToday(now).getTime();
  const dueAt = timestamp(task.dueAt);

  if (task.status === 'open') {
    return dueAt !== null && dueAt <= end;
  }

  const completedAt = timestamp(task.completedAt);
  return isToday(dueAt, start, end) || isToday(completedAt, start, end);
}

export function taskProgress(tasks: TaskLike[], now: Date = new Date()): TaskProgress {
  const todaySet = tasks.filter((task) => isTaskInTodaySet(task, now));
  const total = todaySet.length;
  const done = todaySet.filter((task) => task.status === 'done').length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, percent };
}

export function openTasksForToday(tasks: Task[], now: Date = new Date()): Task[] {
  return tasks.filter((task) => task.status === 'open' && isTaskInTodaySet(task, now));
}

/**
 * The dashboard list and the aquarium must use the same set, otherwise a
 * completed task is counted by the aquarium but is invisible in the list.
 */
export function dashboardTasksForToday(tasks: Task[], now: Date = new Date()): Task[] {
  return tasks.filter((task) => isTaskInTodaySet(task, now));
}

export function aquariumBand(percent: number): AquariumBand {
  if (percent <= 0) return 'empty';
  if (percent <= 33) return 'rose';
  if (percent <= 66) return 'sky';
  if (percent <= 99) return 'teal';
  return 'emerald';
}

export function sumSelectedAccountsByn(accounts: FinanceAccountWithBalance[]): string {
  const total = accounts.reduce(
    (sum, account) => sum.plus(new Decimal(account.balanceBase)),
    new Decimal(0),
  );
  return total.toFixed(2);
}

export function findUsdRate(rates: FinanceFxRate[] | null | undefined): string | null {
  return rates?.find((rate) => rate.currency === 'USD')?.rate ?? null;
}

function parseRate(rate: string | null): Decimal | null {
  if (rate === null) return null;
  let parsed: Decimal;
  try {
    parsed = new Decimal(rate);
  } catch {
    return null;
  }
  if (!parsed.isFinite() || parsed.lte(0)) return null;
  return parsed;
}

export function usdToByn(value: string, rate: string | null): string | null {
  const parsedRate = parseRate(rate);
  if (parsedRate === null) return null;
  return new Decimal(value).times(parsedRate).toFixed(2);
}

export function bynToUsd(value: string, rate: string | null): string | null {
  const parsedRate = parseRate(rate);
  if (parsedRate === null) return null;
  return new Decimal(value).div(parsedRate).toFixed(2);
}

export function averagePerDay(totalBase: string, elapsedDays: number): string {
  return new Decimal(totalBase).div(Math.max(1, elapsedDays)).toFixed(2);
}

export function noteExcerpt(body: string, maxLength = 120): string {
  const collapsed = body.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLength) return collapsed;
  const budget = Math.max(0, maxLength - 1);
  return `${collapsed.slice(0, budget)}…`;
}
