import { describe, expect, it } from 'vitest';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceJournalResponse,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/contracts';
import { financeJournalRows } from './finance-view-model';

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
