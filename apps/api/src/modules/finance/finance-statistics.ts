import type {
  FinanceAccountKind,
  FinanceCategoryTotal,
  FinanceStatisticsBucket,
  FinanceStatisticsBucketKind,
  FinanceStatisticsPreset,
  FinanceStatisticsResponse,
  FinanceStatisticsTotals,
} from '@nexter/contracts';
import { Decimal, decimal } from '../../shared/money/decimal';

export interface FinanceStatisticsTransactionInput {
  kind: 'income' | 'expense';
  occurredOn: string;
  baseAmount: string;
  categoryId: string | null;
}

export interface FinanceStatisticsTransferInput {
  occurredOn: string;
  fromAccountId: string;
  toAccountId: string;
  fromBaseAmount: string;
}

export interface FinanceStatisticsAccountInput {
  id: string;
  kind: FinanceAccountKind;
}

export interface FinanceStatisticsCategoryInput {
  id: string;
  name: string;
}

export interface FinanceStatisticsRange {
  from: string | null;
  to: string | null;
  previousFrom: string | null;
  previousTo: string | null;
  bucketKind: FinanceStatisticsBucketKind;
}

const DAY_MS = 86_400_000;
const CREDIT_REPAYMENT_NAME = 'Погашение кредита';

function utc(iso: string): number {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  return iso(utc(isoDate) + days * DAY_MS);
}

function daysInclusive(from: string, to: string): number {
  return Math.max(1, Math.round((utc(to) - utc(from)) / DAY_MS) + 1);
}

function monthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return iso(Date.UTC(year, monthNumber, 0));
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return iso(Date.UTC(year, monthNumber - 1 + delta, 1)).slice(0, 7);
}

function dayInYear(monthDay: string, year: number): string {
  const [month, day] = monthDay.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) {
    return iso(Date.UTC(year, month, 0));
  }
  return iso(date.getTime());
}

export function resolveFinanceStatisticsRange(
  preset: FinanceStatisticsPreset,
  anchor: string,
): FinanceStatisticsRange {
  if (preset === 'day') {
    return {
      from: anchor,
      to: anchor,
      previousFrom: addDays(anchor, -1),
      previousTo: addDays(anchor, -1),
      bucketKind: 'day',
    };
  }

  if (preset === 'week') {
    return {
      from: addDays(anchor, -6),
      to: anchor,
      previousFrom: addDays(anchor, -13),
      previousTo: addDays(anchor, -7),
      bucketKind: 'day',
    };
  }

  if (preset === 'month') {
    const month = anchor.slice(0, 7);
    const previousMonth = shiftMonth(month, -1);
    return {
      from: `${month}-01`,
      to: anchor,
      previousFrom: `${previousMonth}-01`,
      previousTo: monthEnd(previousMonth),
      bucketKind: 'day',
    };
  }

  if (preset === 'ytd') {
    const year = Number(anchor.slice(0, 4));
    const monthDay = anchor.slice(5);
    return {
      from: `${year}-01-01`,
      to: anchor,
      previousFrom: `${year - 1}-01-01`,
      previousTo: dayInYear(monthDay, year - 1),
      bucketKind: 'month',
    };
  }

  if (preset === 'year') {
    const from = addDays(anchor, -364);
    const previousTo = addDays(anchor, -365);
    return {
      from,
      to: anchor,
      previousFrom: addDays(previousTo, -364),
      previousTo,
      bucketKind: 'month',
    };
  }

  return {
    from: null,
    to: null,
    previousFrom: null,
    previousTo: null,
    bucketKind: 'month',
  };
}

interface Movement {
  kind: 'income' | 'expense';
  date: string;
  amount: Decimal;
  categoryKey: string;
  categoryId: string | null;
  categoryName: string;
}

function emptyTotals(): FinanceStatisticsTotals {
  return {
    incomeBase: '0.00',
    expenseBase: '0.00',
    netBase: '0.00',
    incomeCount: 0,
    expenseCount: 0,
  };
}

function totalsFor(
  movements: readonly Movement[],
  from: string | null,
  to: string | null,
): FinanceStatisticsTotals {
  if (!from || !to) return emptyTotals();
  let income = new Decimal(0);
  let expense = new Decimal(0);
  let incomeCount = 0;
  let expenseCount = 0;

  for (const movement of movements) {
    if (movement.date < from || movement.date > to) continue;
    if (movement.kind === 'income') {
      income = income.plus(movement.amount);
      incomeCount += 1;
    } else {
      expense = expense.plus(movement.amount);
      expenseCount += 1;
    }
  }

  return {
    incomeBase: income.toFixed(2),
    expenseBase: expense.toFixed(2),
    netBase: income.minus(expense).toFixed(2),
    incomeCount,
    expenseCount,
  };
}

function categoriesFor(
  movements: readonly Movement[],
  kind: 'income' | 'expense',
): FinanceCategoryTotal[] {
  const totals = new Map<string, FinanceCategoryTotal>();

  for (const movement of movements) {
    if (movement.kind !== kind) continue;
    const key = movement.categoryKey;
    const existing =
      totals.get(key) ??
      ({
        categoryId: movement.categoryId,
        name: movement.categoryName,
        kind,
        amountBase: '0.00',
        count: 0,
      } satisfies FinanceCategoryTotal);
    existing.amountBase = decimal(existing.amountBase).plus(movement.amount).toFixed(2);
    existing.count += 1;
    totals.set(key, existing);
  }

  return [...totals.values()].sort((left, right) =>
    decimal(right.amountBase).comparedTo(decimal(left.amountBase)),
  );
}

function buildBuckets(
  preset: FinanceStatisticsPreset,
  range: FinanceStatisticsRange,
  movements: readonly Movement[],
): FinanceStatisticsBucket[] {
  const spans: Array<{ key: string; from: string; to: string }> = [];

  if (preset === 'day' && range.from && range.to) {
    spans.push({ key: range.from, from: range.from, to: range.to });
  } else if (preset === 'week' && range.from && range.to) {
    for (let index = 0; index < 7; index += 1) {
      const date = addDays(range.from, index);
      spans.push({ key: date, from: date, to: date });
    }
  } else if (preset === 'month' && range.from) {
    const month = range.from.slice(0, 7);
    const end = monthEnd(month);
    spans.push(
      { key: `${month}-01`, from: `${month}-01`, to: `${month}-07` },
      { key: `${month}-08`, from: `${month}-08`, to: `${month}-14` },
      { key: `${month}-15`, from: `${month}-15`, to: `${month}-21` },
      { key: `${month}-22`, from: `${month}-22`, to: end },
    );
  } else if (range.from && range.to) {
    let month = range.from.slice(0, 7);
    const lastMonth = range.to.slice(0, 7);
    while (month <= lastMonth) {
      const bucketFrom = `${month}-01` < range.from ? range.from : `${month}-01`;
      const bucketTo = monthEnd(month) > range.to ? range.to : monthEnd(month);
      spans.push({
        key: month,
        from: bucketFrom,
        to: bucketTo,
      });
      month = shiftMonth(month, 1);
    }
  }

  return spans.map((span) => ({
    ...span,
    ...totalsFor(
      movements.filter((movement) => movement.date >= span.from && movement.date <= span.to),
      span.from,
      span.to,
    ),
  }));
}

export function buildFinanceStatistics(input: {
  preset: FinanceStatisticsPreset;
  anchor: string;
  transactions: readonly FinanceStatisticsTransactionInput[];
  transfers: readonly FinanceStatisticsTransferInput[];
  accounts: readonly FinanceStatisticsAccountInput[];
  categories: readonly FinanceStatisticsCategoryInput[];
}): FinanceStatisticsResponse {
  const { preset, anchor, transactions, transfers, accounts, categories } = input;
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const movements: Movement[] = [];

  for (const transaction of transactions) {
    const category = transaction.categoryId ? categoryById.get(transaction.categoryId) : null;
    const fallbackKey =
      transaction.categoryId !== null
        ? `category:${transaction.categoryId}`
        : `uncategorized:${transaction.kind}`;
    movements.push({
      kind: transaction.kind,
      date: transaction.occurredOn,
      amount: decimal(transaction.baseAmount),
      categoryKey: fallbackKey,
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? 'Без категории',
    });
  }

  for (const transfer of transfers) {
    const from = accountById.get(transfer.fromAccountId);
    const to = accountById.get(transfer.toAccountId);
    if (!from || !to || to.kind !== 'credit' || from.kind === 'credit') continue;
    movements.push({
      kind: 'expense',
      date: transfer.occurredOn,
      amount: decimal(transfer.fromBaseAmount),
      categoryKey: 'credit_repayment',
      categoryId: null,
      categoryName: CREDIT_REPAYMENT_NAME,
    });
  }

  let range = resolveFinanceStatisticsRange(preset, anchor);
  if (preset === 'all') {
    if (movements.length === 0) {
      range = { ...range, from: null, to: null };
    } else {
      const dates = movements.map((movement) => movement.date).sort();
      range = { ...range, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null };
    }
  }

  const inRange =
    range.from && range.to
      ? movements.filter((movement) => movement.date >= range.from! && movement.date <= range.to!)
      : [];
  const totals = totalsFor(movements, range.from, range.to);
  const previous =
    preset === 'all' ? null : totalsFor(movements, range.previousFrom, range.previousTo);
  const expenseCategories = categoriesFor(inRange, 'expense');
  const incomeCategories = categoriesFor(inRange, 'income');

  const totalIncome = decimal(totals.incomeBase);
  const totalExpense = decimal(totals.expenseBase);
  const days = range.from && range.to ? daysInclusive(range.from, range.to) : 1;
  const activeDays = new Set(inRange.map((movement) => movement.date)).size;
  let largestExpense = new Decimal(0);
  let largestIncome = new Decimal(0);
  let creditRepaid = new Decimal(0);

  for (const movement of inRange) {
    if (movement.kind === 'income') {
      if (movement.amount.gt(largestIncome)) largestIncome = movement.amount;
    } else {
      if (movement.amount.gt(largestExpense)) largestExpense = movement.amount;
      if (movement.categoryKey === 'credit_repayment') {
        creditRepaid = creditRepaid.plus(movement.amount);
      }
    }
  }

  const averageExpenseBase =
    totals.expenseCount > 0 ? totalExpense.div(totals.expenseCount).toFixed(2) : '0.00';

  return {
    preset,
    bucketKind: range.bucketKind,
    from: range.from,
    to: range.to,
    previousFrom: range.previousFrom,
    previousTo: range.previousTo,
    totals,
    previous,
    buckets: buildBuckets(preset, range, inRange),
    expenseCategories,
    incomeCategories,
    metrics: {
      days,
      avgIncomePerDay: totalIncome.div(days).toFixed(2),
      avgExpensePerDay: totalExpense.div(days).toFixed(2),
      activeDays,
      largestExpenseBase: largestExpense.toFixed(2),
      largestIncomeBase: largestIncome.toFixed(2),
      categoriesCount: expenseCategories.length + incomeCategories.length,
      averageExpenseBase,
      creditRepaidBase: creditRepaid.toFixed(2),
    },
  };
}
