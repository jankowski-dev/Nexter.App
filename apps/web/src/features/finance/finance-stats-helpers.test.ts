import { describe, expect, it } from 'vitest';
import type {
  FinanceCategory,
  FinanceCategoryTotal,
  FinanceStatisticsResponse,
} from '@nexter/contracts';
import {
  buildExpenseBreakdown,
  formatFinanceBucketLabel,
  formatFinanceRangeLabel,
  formatSignedBase,
  formatSignedPercent,
  groupJournalRows,
  journalRowsForView,
  signedFinanceMoney,
} from './finance-view-model';
import type { FinanceJournalRow } from './finance-view-model';

const categories: FinanceCategory[] = [
  {
    id: 'food',
    name: 'Продукты',
    kind: 'expense',
    color: 'green',
    icon: null,
    sortOrder: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'car',
    name: 'Автомобиль',
    kind: 'expense',
    color: 'blue',
    icon: null,
    sortOrder: 1,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const totals: FinanceCategoryTotal[] = [
  { categoryId: 'food', name: 'Продукты', kind: 'expense', amountBase: '60.00', count: 3 },
  { categoryId: 'car', name: 'Автомобиль', kind: 'expense', amountBase: '30.00', count: 2 },
  { categoryId: null, name: 'Без категории', kind: 'expense', amountBase: '10.00', count: 1 },
];

function row(overrides: Partial<FinanceJournalRow>): FinanceJournalRow {
  return {
    id: 't:1',
    type: 'expense',
    date: '2026-12-16',
    title: 'Продукты',
    subtitle: 'Продукты · Карта',
    amount: '20.00',
    currency: 'BYN',
    baseAmount: '20.00',
    archived: false,
    ...overrides,
  };
}

describe('finance formatting helpers', () => {
  it('formats signed money and percentage', () => {
    expect(signedFinanceMoney('100.50', 'BYN')).toBe('+100,50 BYN');
    expect(signedFinanceMoney('-40.00', 'BYN')).toBe('−40,00 BYN');
    expect(formatSignedBase('650.00')).toBe('+650,00 BYN');
    expect(formatSignedPercent(37.5)).toBe('+37,5%');
    expect(formatSignedPercent(-4.04)).toBe('−4,0%');
  });

  it('builds an expense breakdown with the rest bucket and category colors', () => {
    const breakdown = buildExpenseBreakdown(totals, categories, 2);
    expect(breakdown.map((item) => item.name)).toEqual(['Продукты', 'Автомобиль', 'Прочие (1)']);
    expect(breakdown[0]).toMatchObject({ percent: 60, hex: '#10b981', count: 3 });
    expect(breakdown[1]).toMatchObject({ percent: 30, hex: '#0ea5e9' });
    expect(breakdown[2]).toMatchObject({ percent: 10, hex: '#94a3b8', isRest: true });
  });

  it('gives credit repayment a dedicated accent color', () => {
    const breakdown = buildExpenseBreakdown(
      [
        {
          categoryId: null,
          name: 'Погашение кредита',
          kind: 'expense',
          amountBase: '61.55',
          count: 1,
        },
      ],
      categories,
    );
    expect(breakdown[0]?.hex).toBe('#f43f5e');
  });
});

describe('finance statistics labels', () => {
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

  it('formats chart and table bucket labels', () => {
    const bucket = {
      key: '2026-12-08',
      from: '2026-12-08',
      to: '2026-12-14',
      incomeBase: '0.00',
      expenseBase: '0.00',
      netBase: '0.00',
      incomeCount: 0,
      expenseCount: 0,
    };
    expect(formatFinanceBucketLabel(bucket, 'month', 'day')).toBe('8–14 дек');
    expect(
      formatFinanceBucketLabel(
        { ...bucket, key: '2026-12-16', from: '2026-12-16', to: '2026-12-16' },
        'day',
        'day',
      ),
    ).toBe('16 дек');
    expect(
      formatFinanceBucketLabel(
        { ...bucket, key: '2026-11', from: '2026-11-01', to: '2026-11-30' },
        'all',
        'month',
      ),
    ).toBe('ноя');
  });
});

describe('journal filtering and grouping', () => {
  const rows: FinanceJournalRow[] = [
    row({
      id: 't:1',
      type: 'income',
      date: '2026-12-16',
      title: 'Отделка',
      baseAmount: '850.00',
      amount: '850.00',
    }),
    row({
      id: 't:2',
      type: 'expense',
      date: '2026-12-16',
      title: 'Продукты',
      baseAmount: '20.52',
      amount: '20.52',
    }),
    row({
      id: 'r:1',
      type: 'transfer',
      date: '2026-12-10',
      title: 'Пополнение карты',
      baseAmount: '200.00',
      amount: '200.00',
      subtitle: 'Наличные → Карта',
    }),
    row({
      id: 't:3',
      type: 'expense',
      date: '2026-12-06',
      title: 'Ошибочный расход',
      baseAmount: '10.00',
      amount: '10.00',
      archived: true,
    }),
  ];

  it('filters by type, archived tab and search, then sorts by amount', () => {
    expect(journalRowsForView(rows, 'all', '', 'date').map((item) => item.id)).toEqual([
      't:2',
      't:1',
      'r:1',
    ]);
    expect(journalRowsForView(rows, 'cancelled', '', 'date').map((item) => item.id)).toEqual([
      't:3',
    ]);
    expect(journalRowsForView(rows, 'expense', 'продукт', 'date').map((item) => item.id)).toEqual([
      't:2',
    ]);
    expect(journalRowsForView(rows, 'all', '', 'amount').map((item) => item.id)).toEqual([
      't:1',
      'r:1',
      't:2',
    ]);
  });

  it('groups rows by day and computes day net flow', () => {
    const groups = groupJournalRows(rows.filter((item) => !item.archived));
    expect(groups).toHaveLength(2);
    expect(groups[0]?.date).toBe('2026-12-16');
    expect(groups[0]?.netBase).toBe('829.48');
    expect(groups[0]?.rows).toHaveLength(2);
  });
});
