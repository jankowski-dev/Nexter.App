import { describe, expect, it } from 'vitest';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCategoryTotal,
  FinanceJournalResponse,
  FinanceMonthTotal,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/contracts';
import {
  buildCategorySections,
  financeJournalRows,
  formatShare,
  rateInputValue,
  summarizeMonths,
  usdEquivalent,
} from './finance-view-model';

function category(
  overrides: Partial<FinanceCategoryTotal> &
    Pick<FinanceCategoryTotal, 'name' | 'kind' | 'amountBase'>,
): FinanceCategoryTotal {
  return {
    categoryId: null,
    count: 1,
    ...overrides,
  };
}

function month(monthKey: string, incomeBase: string, expenseBase: string): FinanceMonthTotal {
  return {
    month: monthKey,
    incomeBase,
    expenseBase,
    netBase: String(Number(incomeBase) - Number(expenseBase)),
    incomeCount: 0,
    expenseCount: 0,
  };
}

describe('buildCategorySections', () => {
  it('splits income and expenses and computes shares inside each section', () => {
    const sections = buildCategorySections([
      category({ name: 'Продукты', kind: 'expense', amountBase: '60.00' }),
      category({ name: 'Транспорт', kind: 'expense', amountBase: '40.00' }),
      category({ name: 'Зарплата', kind: 'income', amountBase: '250.00' }),
    ]);

    expect(sections.map((section) => section.label)).toEqual(['Расходы', 'Доходы']);
    expect(sections[0]?.totalBase).toBe('100.00');
    expect(sections[0]?.slices.map((slice) => slice.name)).toEqual(['Продукты', 'Транспорт']);
    expect(sections[0]?.slices[0]?.percent).toBeCloseTo(60);
    expect(sections[0]?.slices[1]?.percent).toBeCloseTo(40);
    expect(sections[0]?.slices.reduce((sum, slice) => sum + slice.percent, 0)).toBeCloseTo(100);
    expect(sections[1]?.slices[0]?.percent).toBeCloseTo(100);
  });

  it('treats transfer categories as expenses to match the summary table', () => {
    const sections = buildCategorySections([
      category({ name: 'Перевод', kind: 'transfer', amountBase: '15.00' }),
    ]);

    expect(sections).toHaveLength(1);
    expect(sections[0]?.kind).toBe('expense');
    expect(sections[0]?.slices[0]?.name).toBe('Перевод');
  });

  it('returns an empty list when the period has no categories', () => {
    expect(buildCategorySections([])).toEqual([]);
  });
});

describe('summarizeMonths', () => {
  it('sums income and expenses and derives the net flow', () => {
    const totals = summarizeMonths([
      month('2026-10', '100.00', '40.00'),
      month('2026-11', '50.00', '60.00'),
    ]);

    expect(totals).toEqual({
      incomeBase: '150.00',
      expenseBase: '100.00',
      netBase: '50.00',
    });
  });

  it('returns zero totals for an empty range', () => {
    expect(summarizeMonths([])).toEqual({
      incomeBase: '0.00',
      expenseBase: '0.00',
      netBase: '0.00',
    });
  });
});

describe('rateInputValue', () => {
  it('trims database-padded zeros for the rate input', () => {
    expect(rateInputValue('2.96500000')).toBe('2.965');
    expect(rateInputValue('3.00000000')).toBe('3');
    expect(rateInputValue('0.41000000')).toBe('0.41');
    expect(rateInputValue(null)).toBe('');
  });
});

describe('usdEquivalent', () => {
  it('converts BYN to USD with Decimal and rejects missing/zero rates', () => {
    expect(usdEquivalent('296.50', '2.965')).toBe('100.00');
    expect(usdEquivalent('100.00', null)).toBeNull();
    expect(usdEquivalent('100.00', '0')).toBeNull();
    expect(usdEquivalent(null, '2.965')).toBeNull();
  });
});

describe('formatShare', () => {
  it('keeps one decimal for small shares and rounds larger ones', () => {
    expect(formatShare(4.26)).toBe('4.3%');
    expect(formatShare(42.6)).toBe('43%');
    expect(formatShare(0)).toBe('0%');
  });
});

function account(id: string, name: string): FinanceAccountWithBalance {
  return {
    id,
    name,
    kind: 'card',
    currency: 'BYN',
    openingBalance: '0.00',
    openingDate: '2026-01-01',
    fxRate: '1',
    creditLimit: null,
    includeInCapital: true,
    sortOrder: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    balance: '0.00',
    balanceBase: '0.00',
  };
}

function financeCategory(id: string, name: string): FinanceCategory {
  return {
    id,
    name,
    kind: 'expense',
    color: null,
    icon: null,
    sortOrder: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function transaction(overrides: Partial<FinanceTransaction> = {}): FinanceTransaction {
  return {
    id: 't1',
    kind: 'expense',
    occurredOn: '2026-12-05',
    accountId: 'a1',
    categoryId: 'c1',
    amount: '10.00',
    currency: 'BYN',
    fxRate: '1',
    baseAmount: '10.00',
    title: 'Продукты',
    description: null,
    source: 'manual',
    sourceId: null,
    archivedAt: null,
    createdAt: '2026-12-05T00:00:00.000Z',
    updatedAt: '2026-12-05T00:00:00.000Z',
    ...overrides,
  };
}

function transfer(overrides: Partial<FinanceTransfer> = {}): FinanceTransfer {
  return {
    id: 'r1',
    kind: 'exchange',
    occurredOn: '2026-12-04',
    fromAccountId: 'a1',
    toAccountId: 'a2',
    fromAmount: '10.00',
    toAmount: '5.00',
    fromCurrency: 'BYN',
    toCurrency: 'USD',
    fxRate: '2',
    fromBaseAmount: '10.00',
    toBaseAmount: '10.00',
    description: null,
    source: 'manual',
    sourceId: null,
    archivedAt: null,
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  };
}

describe('financeJournalRows', () => {
  it('maps transactions and transfers with account/category details', () => {
    const journal: FinanceJournalResponse = {
      transactions: [transaction()],
      transfers: [transfer()],
    };
    const accountById = new Map([
      ['a1', account('a1', 'Карта')],
      ['a2', account('a2', 'Банк')],
    ]);
    const categoryById = new Map([['c1', financeCategory('c1', 'Продукты')]]);

    const rows = financeJournalRows(journal, accountById, categoryById);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: 't:t1',
      type: 'expense',
      title: 'Продукты',
      subtitle: 'Продукты · Карта',
      archived: false,
    });
    expect(rows[0]?.transaction?.id).toBe('t1');
    expect(rows[1]).toMatchObject({
      id: 'r:r1',
      type: 'transfer',
      title: 'Обмен валют',
      subtitle: 'Карта → Банк',
      archived: false,
    });
    expect(rows[1]?.transfer?.id).toBe('r1');
  });
});
