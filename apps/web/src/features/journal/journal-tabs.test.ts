import { describe, expect, it } from 'vitest';
import type { Transaction } from '@nexter/contracts';
import {
  journalSortOptions,
  journalTabs,
  sortJournalTransactions,
  transactionAmountUsd,
} from './journal-page';

function transaction(id: string, occurredAt: string, usdValues: string[]): Transaction {
  return {
    id,
    userId: 'u',
    type: 'trade',
    subtype: 'swap',
    occurredAt,
    source: 'manual',
    sourceId: null,
    tradeGroupId: null,
    importId: null,
    notes: null,
    feesUsd: '0',
    createdAt: occurredAt,
    updatedAt: occurredAt,
    postings: usdValues.map((usdValue, index) => ({
      id: `${id}-${index}`,
      transactionId: id,
      accountId: `account-${index}`,
      assetId: `asset-${index}`,
      amount: '1',
      usdValue,
      createdAt: occurredAt,
    })),
  } as Transaction;
}

describe('journalTabs', () => {
  it('contains exchange, deposit, input and withdrawal in order', () => {
    expect(journalTabs).toEqual([
      { value: 'swap', label: 'Обмен' },
      { value: 'deposit', label: 'Пополнение' },
      { value: 'buy', label: 'Ввод' },
      { value: 'withdrawal', label: 'Вывод' },
    ]);
  });

  it('offers date and amount sorting', () => {
    expect(journalSortOptions).toEqual([
      { value: 'date', label: 'По дате' },
      { value: 'amount', label: 'По сумме' },
    ]);
  });

  it('uses the largest absolute posting value as the operation amount', () => {
    expect(
      transactionAmountUsd(transaction('t', '2026-12-01T10:00:00.000Z', ['-80', '320'])).toFixed(2),
    ).toBe('320.00');
    expect(transactionAmountUsd(transaction('z', '2026-12-01T10:00:00.000Z', [])).toFixed(2)).toBe(
      '0.00',
    );
  });

  it('sorts by date and by amount descending', () => {
    const older = transaction('older', '2026-12-01T10:00:00.000Z', ['50']);
    const newer = transaction('newer', '2026-12-05T10:00:00.000Z', ['10']);
    const biggest = transaction('biggest', '2026-12-03T10:00:00.000Z', ['5', '-500']);
    expect(sortJournalTransactions([older, newer, biggest], 'date').map((item) => item.id)).toEqual(
      ['newer', 'biggest', 'older'],
    );
    expect(
      sortJournalTransactions([older, newer, biggest], 'amount').map((item) => item.id),
    ).toEqual(['biggest', 'older', 'newer']);
  });
});
