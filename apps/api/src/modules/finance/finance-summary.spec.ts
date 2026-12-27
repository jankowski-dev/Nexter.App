import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  financeAccounts,
  financeCategories,
  financeTransactions,
  financeTransfers,
  settings as settingsTable,
  type Database,
} from '@nexter/db';
import type { AuditService } from '../../shared/audit/audit.service';
import { FinanceService, computeTodayExpenseBase } from './finance.service';

describe('computeTodayExpenseBase', () => {
  it('sums expenses and credit repayments for the exact date only', () => {
    expect(
      computeTodayExpenseBase('2026-12-26', {
        transactions: [
          { kind: 'expense', occurredOn: '2026-12-26', baseAmount: '12.50' },
          { kind: 'income', occurredOn: '2026-12-26', baseAmount: '100.00' },
          { kind: 'expense', occurredOn: '2026-12-25', baseAmount: '7.00' },
          { kind: 'expense', occurredOn: '2026-12-26', baseAmount: '0.30' },
        ],
        creditRepayments: [
          { occurredOn: '2026-12-26', fromBaseAmount: '25.00' },
          { occurredOn: '2026-12-25', fromBaseAmount: '10.00' },
        ],
      }),
    ).toBe('37.80');
  });

  it('returns 0.00 when nothing was spent today', () => {
    expect(computeTodayExpenseBase('2026-12-26', { transactions: [], creditRepayments: [] })).toBe(
      '0.00',
    );
  });
});

describe('FinanceService.summary todayExpenseBase', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses the owner-local date in a non-UTC timezone', async () => {
    vi.useFakeTimers();
    // 22:30 UTC is already 2026-12-26 in Pacific/Kiritimati (UTC+14).
    vi.setSystemTime(new Date('2026-12-25T22:30:00.000Z'));

    const now = new Date();
    const account = (overrides: Record<string, unknown>) => ({
      id: 'account',
      name: 'Счёт',
      kind: 'card',
      currency: 'BYN',
      openingBalance: '0.00',
      openingDate: '2026-12-01',
      fxRate: '1',
      creditLimit: null,
      includeInCapital: true,
      sortOrder: 0,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
    const transaction = (kind: 'income' | 'expense', occurredOn: string, baseAmount: string) => ({
      id: `tx-${kind}-${occurredOn}-${baseAmount}`,
      kind,
      occurredOn,
      accountId: 'card',
      categoryId: null,
      amount: baseAmount,
      currency: 'BYN',
      fxRate: '1',
      baseAmount,
      title: 'Операция',
      description: null,
      source: 'manual',
      sourceId: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    const transfer = (
      occurredOn: string,
      fromAccountId: string,
      toAccountId: string,
      fromBaseAmount: string,
    ) => ({
      id: `transfer-${occurredOn}-${toAccountId}`,
      kind: 'credit',
      occurredOn,
      fromAccountId,
      toAccountId,
      fromAmount: fromBaseAmount,
      toAmount: fromBaseAmount,
      fromCurrency: 'BYN',
      toCurrency: 'BYN',
      fxRate: '1',
      fromBaseAmount,
      toBaseAmount: fromBaseAmount,
      description: null,
      source: 'manual',
      sourceId: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const accounts = [
      account({ id: 'card' }),
      account({ id: 'credit', name: 'Кредит', kind: 'credit' }),
    ];
    const transactions = [
      transaction('expense', '2026-12-26', '12.50'),
      transaction('expense', '2026-12-25', '7.00'),
      transaction('expense', '2026-12-20', '100.00'),
      transaction('income', '2026-12-26', '50.00'),
    ];
    const transfers = [
      transfer('2026-12-26', 'card', 'credit', '25.00'),
      transfer('2026-12-25', 'card', 'credit', '10.00'),
      transfer('2026-12-26', 'credit', 'card', '5.00'),
    ];
    const rowsByTable = new Map<unknown, unknown[]>([
      [financeAccounts, accounts],
      [financeTransactions, transactions],
      [financeTransfers, transfers],
      [financeCategories, []],
      [settingsTable, [{ timezone: 'Pacific/Kiritimati' }]],
    ]);
    const db = {
      select: () => ({
        from: (table: unknown) => {
          const rows = rowsByTable.get(table) ?? [];
          return {
            where: () => {
              const promise = Promise.resolve(rows) as Promise<unknown[]> & {
                limit: (count: number) => Promise<unknown[]>;
              };
              promise.limit = async () => rows;
              return promise;
            },
          };
        },
      }),
    } as unknown as Database;
    const service = new FinanceService(db, {
      log: async () => undefined,
    } as unknown as AuditService);

    const summary = await service.summary('user-1', {
      month: '2026-12',
      months: 1,
      all: false,
    });
    expect(summary.todayExpenseBase).toBe('37.50');
    expect(summary.month).toBe('2026-12');
    // The UTC 25th expense is yesterday for this owner and not part of today.
    expect(summary.todayExpenseBase).not.toContain('7.00');
  });

  it('returns 0.00 when the owner has no expenses or repayments today', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T22:30:00.000Z'));
    const rowsByTable = new Map<unknown, unknown[]>([
      [financeAccounts, []],
      [financeTransactions, []],
      [financeTransfers, []],
      [financeCategories, []],
      [settingsTable, [{ timezone: 'Pacific/Kiritimati' }]],
    ]);
    const db = {
      select: () => ({
        from: (table: unknown) => {
          const rows = rowsByTable.get(table) ?? [];
          return {
            where: () => {
              const promise = Promise.resolve(rows) as Promise<unknown[]> & {
                limit: (count: number) => Promise<unknown[]>;
              };
              promise.limit = async () => rows;
              return promise;
            },
          };
        },
      }),
    } as unknown as Database;
    const service = new FinanceService(db, {
      log: async () => undefined,
    } as unknown as AuditService);

    const summary = await service.summary('user-1', { months: 1, all: false });
    expect(summary.todayExpenseBase).toBe('0.00');
  });
});
