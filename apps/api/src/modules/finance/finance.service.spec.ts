import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/db';
import type { FinanceListQuery, FinanceSummaryQuery } from '@nexter/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../shared/audit/audit.service';
import type { Database } from '@nexter/db';
import { FinanceService } from './finance.service';

const USER = 'user-1';
const ACCOUNT_A = 'a0000000-0000-4000-8000-000000000001';
const ACCOUNT_B = 'a0000000-0000-4000-8000-000000000002';
const ACCOUNT_C = 'a0000000-0000-4000-8000-000000000003';
const ACCOUNT_CREDIT = 'a0000000-0000-4000-8000-000000000004';
const CATEGORY_FOOD = 'c0000000-0000-4000-8000-000000000001';
const TXN_INCOME = 't0000000-0000-4000-8000-000000000001';
const TXN_EXPENSE = 't0000000-0000-4000-8000-000000000002';
const TRANSFER = 'f0000000-0000-4000-8000-000000000001';

interface Recorder {
  calls: string[];
  insertValues: unknown[];
  updateValues: unknown[];
}

class FakeQuery implements PromiseLike<unknown> {
  constructor(
    private readonly result: unknown,
    private readonly recorder: Recorder,
  ) {}

  from(..._args: unknown[]): this {
    this.recorder.calls.push('from');
    return this;
  }

  where(..._args: unknown[]): this {
    this.recorder.calls.push('where');
    return this;
  }

  orderBy(..._args: unknown[]): this {
    this.recorder.calls.push('orderBy');
    return this;
  }

  groupBy(..._args: unknown[]): this {
    this.recorder.calls.push('groupBy');
    return this;
  }

  limit(..._args: unknown[]): this {
    this.recorder.calls.push('limit');
    return this;
  }

  values(payload: unknown): this {
    this.recorder.insertValues.push(payload);
    return this;
  }

  set(payload: unknown): this {
    this.recorder.updateValues.push(payload);
    return this;
  }

  returning(): Promise<unknown> {
    return Promise.resolve(this.result);
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }
}

function createFakeDb(results: unknown[]) {
  const queue = [...results];
  const recorder: Recorder = { calls: [], insertValues: [], updateValues: [] };

  const next = (kind: string): FakeQuery => {
    recorder.calls.push(kind);
    if (queue.length === 0) throw new Error(`No fake result queued for ${kind}`);
    return new FakeQuery(queue.shift(), recorder);
  };

  const db = {
    select: (..._args: unknown[]) => next('select'),
    insert: (..._args: unknown[]) => next('insert'),
    update: (..._args: unknown[]) => next('update'),
    delete: (..._args: unknown[]) => next('delete'),
    transaction: async <T>(callback: (tx: unknown) => Promise<T>): Promise<T> => callback(db),
  };

  return {
    db: db as unknown as Database,
    recorder,
    remaining: () => queue.length,
  };
}

function createService(results: unknown[]) {
  const fake = createFakeDb(results);
  const log = vi.fn().mockResolvedValue(undefined);
  const service = new FinanceService(fake.db, { log } as unknown as AuditService);
  return { service, ...fake, log };
}

function account(overrides: Partial<FinanceAccount> = {}): FinanceAccount {
  return {
    id: ACCOUNT_A,
    userId: USER,
    name: 'Счёт',
    kind: 'cash',
    currency: 'BYN',
    openingBalance: '0',
    openingDate: '2026-01-01',
    fxRate: '1',
    creditLimit: null,
    includeInCapital: true,
    sortOrder: 0,
    archivedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function category(overrides: Partial<FinanceCategory> = {}): FinanceCategory {
  return {
    id: CATEGORY_FOOD,
    userId: USER,
    name: 'Еда',
    kind: 'expense',
    color: null,
    icon: null,
    sortOrder: 0,
    archivedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function transaction(overrides: Partial<FinanceTransaction> = {}): FinanceTransaction {
  return {
    id: TXN_INCOME,
    userId: USER,
    kind: 'income',
    occurredOn: '2026-05-10',
    accountId: ACCOUNT_A,
    categoryId: null,
    amount: '200',
    currency: 'BYN',
    fxRate: '1',
    baseAmount: '200.00',
    title: 'Доход',
    description: null,
    source: 'manual',
    sourceId: null,
    importId: null,
    archivedAt: null,
    createdAt: new Date('2026-05-10T00:00:00.000Z'),
    updatedAt: new Date('2026-05-10T00:00:00.000Z'),
    ...overrides,
  };
}

function transfer(overrides: Partial<FinanceTransfer> = {}): FinanceTransfer {
  return {
    id: TRANSFER,
    userId: USER,
    kind: 'other',
    occurredOn: '2026-05-12',
    fromAccountId: ACCOUNT_A,
    toAccountId: ACCOUNT_B,
    fromAmount: '100',
    toAmount: '100',
    fromCurrency: 'BYN',
    toCurrency: 'BYN',
    fxRate: '1.00000000',
    fromBaseAmount: '100.00',
    toBaseAmount: '100.00',
    description: null,
    source: 'manual',
    sourceId: null,
    importId: null,
    archivedAt: null,
    createdAt: new Date('2026-05-12T00:00:00.000Z'),
    updatedAt: new Date('2026-05-12T00:00:00.000Z'),
    ...overrides,
  };
}

describe('FinanceService characterization', () => {
  it('lists accounts with decimal balances, half-even base rounding and sort order', async () => {
    const { service, recorder, remaining } = createService([
      [
        account({ id: ACCOUNT_A, name: 'Наличные', openingBalance: '100', sortOrder: 1 }),
        account({
          id: ACCOUNT_B,
          name: 'Доллары',
          currency: 'USD',
          fxRate: '2.965',
          openingBalance: '0',
          sortOrder: 2,
        }),
        account({
          id: ACCOUNT_C,
          name: 'Копилка',
          kind: 'bank',
          fxRate: '1.25',
          openingBalance: '0.10',
          sortOrder: 3,
        }),
      ],
      [
        transaction({ id: TXN_INCOME, accountId: ACCOUNT_A, kind: 'income', amount: '50' }),
        transaction({ id: TXN_EXPENSE, accountId: ACCOUNT_A, kind: 'expense', amount: '20' }),
      ],
      [
        transfer({
          fromAccountId: ACCOUNT_A,
          toAccountId: ACCOUNT_B,
          fromAmount: '10',
          toAmount: '30',
        }),
      ],
    ]);

    const result = await service.listAccounts(USER);

    expect(result.accounts.map((row) => [row.id, row.balance, row.balanceBase])).toEqual([
      [ACCOUNT_A, '120.00', '120.00'],
      [ACCOUNT_B, '30.00', '88.95'],
      [ACCOUNT_C, '0.10', '0.12'],
    ]);
    expect(result.accounts[0]).toMatchObject({
      name: 'Наличные',
      archivedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(remaining()).toBe(0);
    expect(recorder.calls.filter((call) => call === 'select')).toHaveLength(3);
  });

  it('validates account fxRate and records audit on create', async () => {
    const invalid = createService([]);
    await expect(
      invalid.service.createAccount(
        USER,
        { name: 'Доллары', kind: 'cash', currency: 'USD', openingDate: '2026-05-01' },
        {},
      ),
    ).rejects.toMatchObject({ response: { message: 'A non-BYN account requires an fxRate' } });
    await expect(
      invalid.service.createAccount(
        USER,
        {
          name: 'Доллары',
          kind: 'cash',
          currency: 'USD',
          openingDate: '2026-05-01',
          fxRate: '0',
        },
        {},
      ),
    ).rejects.toMatchObject({ response: { message: 'fxRate must be positive' } });
    expect(invalid.recorder.calls).toEqual([]);

    const created = account({
      currency: 'USD',
      fxRate: '2.965',
      openingBalance: '10',
    });
    const { service, recorder, log } = createService([[created]]);

    const result = await service.createAccount(
      USER,
      {
        name: 'Доллары',
        kind: 'cash',
        currency: 'USD',
        openingDate: '2026-01-01',
        fxRate: '2.965',
        openingBalance: '10',
      },
      { ip: '127.0.0.1', userAgent: 'test-agent' },
    );

    expect(recorder.insertValues[0]).toMatchObject({
      userId: USER,
      name: 'Доллары',
      currency: 'USD',
      fxRate: '2.965',
      openingBalance: '10',
    });
    expect(result).toMatchObject({ id: ACCOUNT_A, balance: '10', balanceBase: '29.65' });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER,
        action: 'finance.account_created',
        entityId: ACCOUNT_A,
        after: expect.objectContaining({ currency: 'USD', fxRate: '2.965' }),
        ip: '127.0.0.1',
        userAgent: 'test-agent',
      }),
      { strict: true },
    );
  });

  it('creates a transaction using the account fxRate and rejects category kind mismatch', async () => {
    const accountRow = account({ currency: 'USD', fxRate: '2.965' });
    const categoryRow = category({ kind: 'expense' });
    const created = transaction({
      kind: 'expense',
      accountId: ACCOUNT_A,
      categoryId: CATEGORY_FOOD,
      amount: '100',
      currency: 'USD',
      fxRate: '2.965',
      baseAmount: '296.50',
      title: 'Покупка',
    });
    const { service, recorder, log } = createService([[accountRow], [categoryRow], [created]]);

    const result = await service.createTransaction(
      USER,
      {
        kind: 'expense',
        occurredOn: '2026-05-10',
        accountId: ACCOUNT_A,
        categoryId: CATEGORY_FOOD,
        amount: '100',
        title: 'Покупка',
      },
      {},
    );

    expect(recorder.insertValues[0]).toMatchObject({
      userId: USER,
      kind: 'expense',
      accountId: ACCOUNT_A,
      categoryId: CATEGORY_FOOD,
      amount: '100',
      currency: 'USD',
      fxRate: '2.965',
      baseAmount: '296.50',
      description: null,
    });
    expect(result).toMatchObject({ id: TXN_INCOME, baseAmount: '296.50', archivedAt: null });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'finance.transaction_created',
        entityId: TXN_INCOME,
        after: expect.objectContaining({ amount: '100', currency: 'USD' }),
      }),
      { strict: true },
    );

    const mismatch = createService([[accountRow], [category({ kind: 'income' })]]);
    await expect(
      mismatch.service.createTransaction(
        USER,
        {
          kind: 'expense',
          occurredOn: '2026-05-10',
          accountId: ACCOUNT_A,
          categoryId: CATEGORY_FOOD,
          amount: '100',
          title: 'Покупка',
        },
        {},
      ),
    ).rejects.toMatchObject({
      response: { message: 'Category kind does not match transaction kind' },
    });
    expect(mismatch.log).not.toHaveBeenCalled();
  });

  it('creates a transfer with derived fxRate and base amounts', async () => {
    const from = account({ currency: 'BYN', fxRate: '1' });
    const to = account({ id: ACCOUNT_B, currency: 'USD', fxRate: '2.965' });
    const created = transfer({
      kind: 'exchange',
      fromAccountId: ACCOUNT_A,
      toAccountId: ACCOUNT_B,
      fromAmount: '100',
      toAmount: '30',
      fromCurrency: 'BYN',
      toCurrency: 'USD',
      fxRate: '0.30000000',
      fromBaseAmount: '100.00',
      toBaseAmount: '88.95',
    });
    const { service, recorder, log } = createService([[from], [to], [created]]);

    const result = await service.createTransfer(
      USER,
      {
        kind: 'exchange',
        occurredOn: '2026-05-12',
        fromAccountId: ACCOUNT_A,
        toAccountId: ACCOUNT_B,
        fromAmount: '100',
        toAmount: '30',
      },
      {},
    );

    expect(recorder.insertValues[0]).toMatchObject({
      userId: USER,
      kind: 'exchange',
      fromAccountId: ACCOUNT_A,
      toAccountId: ACCOUNT_B,
      fromCurrency: 'BYN',
      toCurrency: 'USD',
      fxRate: '0.30000000',
      fromBaseAmount: '100.00',
      toBaseAmount: '88.95',
      description: null,
    });
    expect(result).toMatchObject({ id: TRANSFER, fxRate: '0.30000000', archivedAt: null });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'finance.transfer_created', entityId: TRANSFER }),
      { strict: true },
    );
  });

  it('summarizes months, categories, credit repayments and net worth', async () => {
    const asset = account({
      id: ACCOUNT_A,
      name: 'Наличные',
      openingBalance: '1000',
      sortOrder: 0,
    });
    const credit = account({
      id: ACCOUNT_CREDIT,
      name: 'Кредит',
      kind: 'credit',
      openingBalance: '-500',
      sortOrder: 1,
    });
    const food = category({ id: CATEGORY_FOOD, name: 'Еда', kind: 'expense' });
    const income = transaction({
      id: TXN_INCOME,
      kind: 'income',
      amount: '200',
      baseAmount: '200.00',
      occurredOn: '2026-05-10',
      categoryId: null,
    });
    const expense = transaction({
      id: TXN_EXPENSE,
      kind: 'expense',
      amount: '50',
      baseAmount: '50.00',
      occurredOn: '2026-05-11',
      categoryId: CATEGORY_FOOD,
    });
    const repayment = transfer({
      kind: 'credit',
      occurredOn: '2026-05-12',
      fromAccountId: ACCOUNT_A,
      toAccountId: ACCOUNT_CREDIT,
      fromAmount: '100',
      toAmount: '100',
      fromBaseAmount: '100.00',
      toBaseAmount: '100.00',
    });
    const { service, remaining } = createService([
      [asset, credit],
      [income, expense],
      [repayment],
      [income, expense],
      [repayment],
      [{ timezone: null }],
      [food],
    ]);
    const query: FinanceSummaryQuery = { month: '2026-05', months: 2, all: false };

    const result = await service.summary(USER, query);

    expect(remaining()).toBe(0);
    expect(result).toMatchObject({
      baseCurrency: 'BYN',
      month: '2026-05',
      incomeBase: '200.00',
      expenseBase: '150.00',
      netBase: '50.00',
      assetsBase: '1050.00',
      liabilitiesBase: '400.00',
      netWorthBase: '650.00',
    });
    expect(result.accounts).toEqual([
      { accountId: ACCOUNT_A, balance: '1050.00', balanceBase: '1050.00' },
      { accountId: ACCOUNT_CREDIT, balance: '-400.00', balanceBase: '-400.00' },
    ]);
    expect(result.months).toEqual([
      {
        month: '2026-04',
        incomeBase: '0.00',
        expenseBase: '0.00',
        netBase: '0.00',
        incomeCount: 0,
        expenseCount: 0,
      },
      {
        month: '2026-05',
        incomeBase: '200.00',
        expenseBase: '150.00',
        netBase: '50.00',
        incomeCount: 1,
        expenseCount: 2,
      },
    ]);
    expect(result.categories).toEqual([
      {
        categoryId: null,
        name: 'Без категории',
        kind: 'income',
        amountBase: '200.00',
        count: 1,
      },
      {
        categoryId: null,
        name: 'Погашение кредита',
        kind: 'expense',
        amountBase: '100.00',
        count: 1,
      },
      {
        categoryId: CATEGORY_FOOD,
        name: 'Еда',
        kind: 'expense',
        amountBase: '50.00',
        count: 1,
      },
    ]);
  });

  it('returns empty journal lists for kind filters without querying incompatible tables', async () => {
    const { service, recorder } = createService([]);
    const listQuery: FinanceListQuery = { kind: 'exchange', includeArchived: false, limit: 200 };

    await expect(service.listTransactions(USER, listQuery)).resolves.toEqual({
      transactions: [],
    });
    await expect(service.listTransfers(USER, { ...listQuery, kind: 'income' })).resolves.toEqual({
      transfers: [],
    });
    expect(recorder.calls).toEqual([]);

    const journal = createService([[transaction()]]);
    const response = await journal.service.journal(USER, {
      kind: 'income',
      includeArchived: false,
      limit: 200,
    });
    expect(response.transactions).toHaveLength(1);
    expect(response.transfers).toEqual([]);
    expect(journal.recorder.calls.filter((call) => call === 'select')).toHaveLength(1);
  });
});
