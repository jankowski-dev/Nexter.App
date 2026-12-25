import { describe, expect, it } from 'vitest';
import type { FinanceCategory, FinanceCategoryTotal } from '@nexter/contracts';
import type { FinanceJournalRow } from './finance-view-model';
import {
  SIGNAL_CATEGORY_MODAL_HINT,
  SIGNAL_JOURNAL_FILTERS,
  SIGNAL_TRANSFER_HINTS,
  buildSignalOverviewCategoryRows,
  matchesSignalJournalFilter,
  resolveSignalSelectedAccountId,
  signalJournalCounts,
  signalStatisticsAverages,
  signalTransferHint,
} from './signal-finance-helpers';

function category(
  overrides: Partial<FinanceCategory> & Pick<FinanceCategory, 'id' | 'name'>,
): FinanceCategory {
  return {
    kind: 'expense',
    color: 'blue',
    icon: null,
    sortOrder: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function total(
  overrides: Partial<FinanceCategoryTotal> & Pick<FinanceCategoryTotal, 'name'>,
): FinanceCategoryTotal {
  return {
    categoryId: null,
    kind: 'expense',
    amountBase: '0.00',
    count: 0,
    ...overrides,
  };
}

function journalRow(
  overrides: Partial<FinanceJournalRow> & Pick<FinanceJournalRow, 'id' | 'type'>,
): FinanceJournalRow {
  return {
    date: '2026-12-16',
    title: 'Операция',
    subtitle: '',
    amount: '10.00',
    currency: 'BYN',
    baseAmount: '10.00',
    archived: false,
    ...overrides,
  };
}

describe('Signal finance overview categories', () => {
  const categories: FinanceCategory[] = [
    category({ id: 'food', name: 'Продукты', sortOrder: 0 }),
    category({ id: 'rent', name: 'Жильё', sortOrder: 1 }),
    category({
      id: 'old',
      name: 'Старая категория',
      sortOrder: 2,
      archivedAt: '2026-01-02T00:00:00.000Z',
    }),
    category({ id: 'salary', name: 'Зарплата', kind: 'income', sortOrder: 0 }),
    category({ id: 'transfer', name: 'Перевод', kind: 'transfer', sortOrder: 0 }),
  ];

  it('lists every active category including zero amounts and keeps unmatched totals', () => {
    const totals: FinanceCategoryTotal[] = [
      total({ categoryId: 'rent', name: 'Жильё', amountBase: '500.00', count: 1 }),
      total({
        categoryId: 'salary',
        name: 'Зарплата',
        kind: 'income',
        amountBase: '1000.00',
        count: 1,
      }),
      total({ categoryId: 'old', name: 'Старая категория', amountBase: '50.00', count: 2 }),
      total({ categoryId: null, name: 'Без категории', amountBase: '25.00', count: 1 }),
      total({ categoryId: null, name: 'Погашение кредита', amountBase: '100.00', count: 1 }),
      total({ categoryId: 'ignored', name: 'Неизвестная', amountBase: '999.00', count: 1 }),
    ];

    const rows = buildSignalOverviewCategoryRows(categories, totals, 'expense');
    expect(rows.map((row) => [row.name, row.amountBase])).toEqual([
      ['Неизвестная', '999.00'],
      ['Жильё', '500.00'],
      ['Погашение кредита', '100.00'],
      ['Старая категория', '50.00'],
      ['Без категории', '25.00'],
      ['Продукты', '0.00'],
    ]);
    expect(rows.find((row) => row.name === 'Продукты')).toMatchObject({
      categoryId: 'food',
      count: 0,
      category: { id: 'food' },
    });
    expect(rows.some((row) => row.name === 'Зарплата')).toBe(false);
    expect(rows.some((row) => row.name === 'Перевод')).toBe(false);
  });

  it('counts credit repayment and uncategorized rows as extra totals', () => {
    const totals: FinanceCategoryTotal[] = [
      total({ categoryId: null, name: 'Погашение кредита', amountBase: '100.00', count: 1 }),
      total({ categoryId: null, name: 'Без категории', amountBase: '25.00', count: 1 }),
    ];
    const rows = buildSignalOverviewCategoryRows(categories, totals, 'expense');
    expect(rows.slice(0, 2).map((row) => row.name)).toEqual(['Погашение кредита', 'Без категории']);
    expect(rows.slice(2).map((row) => [row.name, row.amountBase])).toEqual([
      ['Продукты', '0.00'],
      ['Жильё', '0.00'],
    ]);
  });

  it('lists all active categories with zero amounts when there are no totals yet', () => {
    const rows = buildSignalOverviewCategoryRows(categories, [], 'expense');
    expect(rows.map((row) => [row.name, row.amountBase, row.count])).toEqual([
      ['Продукты', '0.00', 0],
      ['Жильё', '0.00', 0],
    ]);
  });

  it('lists active income categories too, including zero amounts', () => {
    const rows = buildSignalOverviewCategoryRows(categories, [], 'income');
    expect(rows.map((row) => [row.name, row.amountBase])).toEqual([['Зарплата', '0.00']]);
  });
});

describe('Signal finance accounts selection', () => {
  const accounts = [{ id: 'card' }, { id: 'cash' }];

  it('defaults to the first active account and keeps a valid local selection', () => {
    expect(resolveSignalSelectedAccountId(accounts, null)).toBe('card');
    expect(resolveSignalSelectedAccountId(accounts, 'cash')).toBe('cash');
  });

  it('falls back to the first active account when the selected one is gone', () => {
    expect(resolveSignalSelectedAccountId(accounts, 'archived')).toBe('card');
    expect(resolveSignalSelectedAccountId([], 'card')).toBeNull();
  });
});

describe('Signal journal filters', () => {
  const rows: FinanceJournalRow[] = [
    journalRow({ id: 't:income', type: 'income' }),
    journalRow({ id: 't:expense', type: 'expense' }),
    journalRow({ id: 't:cancelled', type: 'expense', archived: true }),
    journalRow({ id: 'r:transfer', type: 'transfer' }),
    journalRow({ id: 'r:cancelled-transfer', type: 'transfer', archived: true }),
  ];

  it('exposes the four mock filters without a separate cancelled pill', () => {
    expect(SIGNAL_JOURNAL_FILTERS).toEqual([
      { value: 'all', label: 'Все' },
      { value: 'income', label: 'Доходы' },
      { value: 'expense', label: 'Расходы' },
      { value: 'transfer', label: 'Переводы' },
    ]);
  });

  it('counts all rows by type including cancelled ones', () => {
    expect(signalJournalCounts(rows)).toEqual({
      all: 5,
      income: 1,
      expense: 2,
      transfer: 2,
    });
  });

  it('keeps cancelled rows reachable under Все and their type filter', () => {
    expect(matchesSignalJournalFilter(rows[2]!, 'all')).toBe(true);
    expect(matchesSignalJournalFilter(rows[2]!, 'expense')).toBe(true);
    expect(matchesSignalJournalFilter(rows[2]!, 'income')).toBe(false);
    expect(matchesSignalJournalFilter(rows[4]!, 'transfer')).toBe(true);
    expect(rows.filter((row) => matchesSignalJournalFilter(row, 'all'))).toHaveLength(5);
  });
});

describe('Signal statistics averages', () => {
  const metrics = { avgIncomePerDay: '40.00', avgExpensePerDay: '10.00' };

  it('divides month-bucket totals by the real bucket count', () => {
    const result = signalStatisticsAverages({
      bucketKind: 'month',
      totals: { incomeBase: '1200.00', expenseBase: '600.00' },
      metrics,
      bucketCount: 12,
    });
    expect(result).toEqual({
      period: 'month',
      incomeLabel: 'Средний доход / месяц',
      expenseLabel: 'Средний расход / месяц',
      incomeValue: '100.00',
      expenseValue: '50.00',
    });
  });

  it('handles partial month ranges without inventing rates', () => {
    const result = signalStatisticsAverages({
      bucketKind: 'month',
      totals: { incomeBase: '100.00', expenseBase: '33.00' },
      metrics,
      bucketCount: 7,
    });
    expect(result.incomeValue).toBe('14.29');
    expect(result.expenseValue).toBe('4.71');
  });

  it('returns empty monthly averages when there are no month buckets', () => {
    const result = signalStatisticsAverages({
      bucketKind: 'month',
      totals: { incomeBase: '0.00', expenseBase: '0.00' },
      metrics,
      bucketCount: 0,
    });
    expect(result.incomeLabel).toBe('Средний доход / месяц');
    expect(result.expenseLabel).toBe('Средний расход / месяц');
    expect(result.incomeValue).toBeNull();
    expect(result.expenseValue).toBeNull();
  });

  it('keeps daily metrics for day-bucket presets', () => {
    const result = signalStatisticsAverages({
      bucketKind: 'day',
      totals: { incomeBase: '1200.00', expenseBase: '600.00' },
      metrics,
      bucketCount: 0,
    });
    expect(result).toEqual({
      period: 'day',
      incomeLabel: 'Средний доход / день',
      expenseLabel: 'Средний расход / день',
      incomeValue: '40.00',
      expenseValue: '10.00',
    });
  });
});

describe('Signal finance modal hints', () => {
  it('provides a production hint for every transfer type', () => {
    expect(Object.keys(SIGNAL_TRANSFER_HINTS)).toEqual([
      'exchange',
      'card_topup',
      'credit',
      'other',
    ]);
    expect(signalTransferHint('exchange')).toContain('НБРБ');
    expect(signalTransferHint('credit')).toContain('учитывается в расходах');
    expect(signalTransferHint('card_topup')).not.toContain('без изменения капитала');
    for (const hint of Object.values(SIGNAL_TRANSFER_HINTS)) {
      expect(hint.length).toBeGreaterThan(10);
    }
  });

  it('mentions archiving without deleting history in the category hint', () => {
    expect(SIGNAL_CATEGORY_MODAL_HINT).toContain('архивировать');
    expect(SIGNAL_CATEGORY_MODAL_HINT).toContain('истории');
  });
});
