import { describe, expect, it } from 'vitest';
import type { FinanceStatisticsResponse } from '@nexter/contracts';
import { formatFinanceRangeLabel } from './finance-view-model';

function stats(overrides: Partial<FinanceStatisticsResponse>): FinanceStatisticsResponse {
  return {
    preset: 'month',
    bucketKind: 'day',
    from: '2026-12-01',
    to: '2026-12-16',
    previousFrom: '2026-11-01',
    previousTo: '2026-11-30',
    totals: {
      incomeBase: '0.00',
      expenseBase: '0.00',
      netBase: '0.00',
      incomeCount: 0,
      expenseCount: 0,
    },
    previous: null,
    buckets: [],
    expenseCategories: [],
    incomeCategories: [],
    metrics: {
      days: 16,
      avgIncomePerDay: '0.00',
      avgExpensePerDay: '0.00',
      activeDays: 0,
      largestExpenseBase: '0.00',
      largestIncomeBase: '0.00',
      categoriesCount: 0,
      averageExpenseBase: '0.00',
      creditRepaidBase: '0.00',
    },
    ...overrides,
  };
}

describe('finance statistics labels', () => {
  it('formats range labels for each preset', () => {
    expect(
      formatFinanceRangeLabel(stats({ preset: 'day', from: '2026-12-16', to: '2026-12-16' })),
    ).toBe('16 декабря 2026');
    expect(
      formatFinanceRangeLabel(stats({ preset: 'week', from: '2026-12-10', to: '2026-12-16' })),
    ).toBe('10 — 16 декабря 2026');
    expect(formatFinanceRangeLabel(stats({ preset: 'month' }))).toBe('Декабрь 2026');
    expect(formatFinanceRangeLabel(stats({ preset: 'all', from: null, to: null }))).toBe(
      'Нет операций',
    );
  });
});
