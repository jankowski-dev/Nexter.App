import { describe, expect, it } from 'vitest';
import { buildFinanceStatistics, resolveFinanceStatisticsRange } from './finance-statistics';

const accounts = [
  { id: 'card', kind: 'card' as const },
  { id: 'cash', kind: 'cash' as const },
  { id: 'credit', kind: 'credit' as const },
];

const categories = [
  { id: 'food', name: 'Продукты' },
  { id: 'salary', name: 'Зарплата' },
];

const transactions = [
  {
    kind: 'income' as const,
    occurredOn: '2026-12-16',
    baseAmount: '1000.00',
    categoryId: 'salary',
  },
  {
    kind: 'expense' as const,
    occurredOn: '2026-12-16',
    baseAmount: '250.00',
    categoryId: 'food',
  },
  {
    kind: 'expense' as const,
    occurredOn: '2026-12-10',
    baseAmount: '50.00',
    categoryId: null,
  },
  {
    kind: 'income' as const,
    occurredOn: '2026-11-12',
    baseAmount: '600.00',
    categoryId: 'salary',
  },
  {
    kind: 'expense' as const,
    occurredOn: '2026-11-13',
    baseAmount: '200.00',
    categoryId: 'food',
  },
];

const transfers = [
  {
    occurredOn: '2026-12-10',
    fromAccountId: 'card',
    toAccountId: 'credit',
    fromBaseAmount: '50.00',
  },
  {
    occurredOn: '2026-12-11',
    fromAccountId: 'card',
    toAccountId: 'cash',
    fromBaseAmount: '999.00',
  },
  {
    occurredOn: '2026-12-12',
    fromAccountId: 'credit',
    toAccountId: 'card',
    fromBaseAmount: '888.00',
  },
];

describe('resolveFinanceStatisticsRange', () => {
  it('resolves month-to-date and the full previous calendar month', () => {
    expect(resolveFinanceStatisticsRange('month', '2026-12-16')).toEqual({
      from: '2026-12-01',
      to: '2026-12-16',
      previousFrom: '2026-11-01',
      previousTo: '2026-11-30',
      bucketKind: 'day',
    });
  });

  it('resolves rolling week, ytd and year ranges', () => {
    expect(resolveFinanceStatisticsRange('week', '2026-12-16')).toMatchObject({
      from: '2026-12-10',
      to: '2026-12-16',
      previousFrom: '2026-12-03',
      previousTo: '2026-12-09',
    });
    expect(resolveFinanceStatisticsRange('ytd', '2026-12-16')).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-16',
      previousFrom: '2025-01-01',
      previousTo: '2025-12-16',
    });
    expect(resolveFinanceStatisticsRange('year', '2026-12-16')).toMatchObject({
      from: '2025-12-17',
      to: '2026-12-16',
      previousFrom: '2024-12-17',
      previousTo: '2025-12-16',
      bucketKind: 'month',
    });
  });
});

describe('buildFinanceStatistics', () => {
  it('includes credit repayments in expenses and excludes other transfers', () => {
    const stats = buildFinanceStatistics({
      preset: 'month',
      anchor: '2026-12-16',
      transactions,
      transfers,
      accounts,
      categories,
    });

    expect(stats.totals).toEqual({
      incomeBase: '1000.00',
      expenseBase: '350.00',
      netBase: '650.00',
      incomeCount: 1,
      expenseCount: 3,
    });
    expect(stats.previous).toMatchObject({
      incomeBase: '600.00',
      expenseBase: '200.00',
      netBase: '400.00',
    });
    expect(stats.expenseCategories.map((item) => [item.name, item.amountBase])).toEqual([
      ['Продукты', '250.00'],
      ['Без категории', '50.00'],
      ['Погашение кредита', '50.00'],
    ]);
    expect(stats.incomeCategories).toEqual([
      {
        categoryId: 'salary',
        name: 'Зарплата',
        kind: 'income',
        amountBase: '1000.00',
        count: 1,
      },
    ]);
    expect(stats.metrics).toMatchObject({
      days: 16,
      activeDays: 2,
      largestExpenseBase: '250.00',
      largestIncomeBase: '1000.00',
      categoriesCount: 4,
      creditRepaidBase: '50.00',
      avgIncomePerDay: '62.50',
      avgExpensePerDay: '21.88',
    });
    expect(stats.buckets.map((bucket) => [bucket.from, bucket.to, bucket.expenseBase])).toEqual([
      ['2026-12-01', '2026-12-07', '0.00'],
      ['2026-12-08', '2026-12-14', '100.00'],
      ['2026-12-15', '2026-12-21', '250.00'],
      ['2026-12-22', '2026-12-31', '0.00'],
    ]);
  });

  it('builds 7 daily buckets for a week and an all-time range without comparison', () => {
    const week = buildFinanceStatistics({
      preset: 'week',
      anchor: '2026-12-16',
      transactions,
      transfers,
      accounts,
      categories,
    });
    expect(week.buckets).toHaveLength(7);
    expect(week.totals.expenseBase).toBe('350.00');

    const all = buildFinanceStatistics({
      preset: 'all',
      anchor: '2026-12-16',
      transactions,
      transfers,
      accounts,
      categories,
    });
    expect(all.from).toBe('2026-11-12');
    expect(all.to).toBe('2026-12-16');
    expect(all.previous).toBeNull();
    expect(all.bucketKind).toBe('month');
    expect(all.buckets.map((bucket) => bucket.key)).toEqual(['2026-11', '2026-12']);
    expect(all.totals.incomeBase).toBe('1600.00');
    expect(all.totals.expenseBase).toBe('550.00');

    const year = buildFinanceStatistics({
      preset: 'year',
      anchor: '2026-12-16',
      transactions,
      transfers,
      accounts,
      categories,
    });
    expect(year.buckets[0]).toMatchObject({ key: '2025-12', from: '2025-12-17', to: '2025-12-31' });
    expect(year.buckets.at(-1)).toMatchObject({
      key: '2026-12',
      from: '2026-12-01',
      to: '2026-12-16',
    });
  });
});
