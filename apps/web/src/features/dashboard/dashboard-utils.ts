import { Decimal } from 'decimal.js';
import type { FinanceAccountWithBalance, FinanceFxRate, Task } from '@nexter/contracts';

export type TaskLike = Pick<Task, 'status' | 'dueAt' | 'completedAt'>;

export function startOfToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

export function endOfToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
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

/**
 * The dashboard task list must use the same today set everywhere so completed
 * tasks remain visible in the list.
 */
export function dashboardTasksForToday(tasks: Task[], now: Date = new Date()): Task[] {
  return tasks.filter((task) => isTaskInTodaySet(task, now));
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
