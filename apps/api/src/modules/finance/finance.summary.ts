import { and, eq, isNull } from 'drizzle-orm';
import {
  financeAccounts,
  financeCategories,
  financeTransactions,
  financeTransfers,
  type Database,
  type FinanceTransaction,
  type FinanceTransfer,
} from '@nexter/db';
import type {
  FinanceCategoryTotal,
  FinanceMonthTotal,
  FinanceStatisticsQuery,
  FinanceStatisticsResponse,
  FinanceSummary,
  FinanceSummaryQuery,
} from '@nexter/contracts';
import { Decimal, decimal } from '../../shared/money/decimal';
import { isoDateInTimeZone, resolveOwnerTimezone } from '../accounting/report-period';
import { buildFinanceStatistics } from './finance-statistics';
import { balances } from './finance.shared';

function monthOf(date: string): string {
  return date.slice(0, 7);
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

/**
 * Today's expense in BYN base for the owner-local date: posted expenses plus
 * transfers into credit accounts (principal repayments), matching month totals.
 */
export function computeTodayExpenseBase(
  today: string,
  source: {
    transactions: readonly Pick<FinanceTransaction, 'kind' | 'occurredOn' | 'baseAmount'>[];
    creditRepayments: readonly Pick<FinanceTransfer, 'occurredOn' | 'fromBaseAmount'>[];
  },
): string {
  let total = new Decimal(0);
  for (const transaction of source.transactions) {
    if (transaction.kind === 'expense' && transaction.occurredOn === today) {
      total = total.plus(decimal(transaction.baseAmount));
    }
  }
  for (const transfer of source.creditRepayments) {
    if (transfer.occurredOn === today) {
      total = total.plus(decimal(transfer.fromBaseAmount));
    }
  }
  return total.toFixed(2);
}

export async function statistics(
  db: Database,
  userId: string,
  query: FinanceStatisticsQuery,
): Promise<FinanceStatisticsResponse> {
  const anchor = query.anchor ?? new Date().toISOString().slice(0, 10);
  const [accounts, transactions, transfers, categories] = await Promise.all([
    db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId)),
    db
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.userId, userId), isNull(financeTransactions.archivedAt))),
    db
      .select()
      .from(financeTransfers)
      .where(and(eq(financeTransfers.userId, userId), isNull(financeTransfers.archivedAt))),
    db.select().from(financeCategories).where(eq(financeCategories.userId, userId)),
  ]);

  return buildFinanceStatistics({
    preset: query.preset,
    anchor,
    transactions: transactions.map((row) => ({
      kind: row.kind,
      occurredOn: row.occurredOn,
      baseAmount: row.baseAmount,
      categoryId: row.categoryId,
    })),
    transfers: transfers.map((row) => ({
      occurredOn: row.occurredOn,
      fromAccountId: row.fromAccountId,
      toAccountId: row.toAccountId,
      fromBaseAmount: row.fromBaseAmount,
    })),
    accounts: accounts.map((row) => ({ id: row.id, kind: row.kind })),
    categories: categories.map((row) => ({ id: row.id, name: row.name })),
  });
}

export async function summary(
  db: Database,
  userId: string,
  query: FinanceSummaryQuery,
): Promise<FinanceSummary> {
  const month = query.month ?? (query.to ? query.to.slice(0, 7) : currentMonth());
  const inSelectedRange = (date: string): boolean => {
    if (query.all) return true;
    if (query.from || query.to) {
      if (query.from && date < query.from) return false;
      if (query.to && date > query.to) return false;
      return true;
    }
    return monthOf(date) === month;
  };

  const accountBalances = await balances(db, userId);
  const accountById = new Map(accountBalances.map((row) => [row.account.id, row.account]));
  const [transactions, transfers] = await Promise.all([
    db
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.userId, userId), isNull(financeTransactions.archivedAt))),
    db
      .select()
      .from(financeTransfers)
      .where(and(eq(financeTransfers.userId, userId), isNull(financeTransfers.archivedAt))),
  ]);
  // A transfer into a credit account from an asset account is a principal repayment.
  // It is a cash-flow expense even though the liability reduction keeps net worth unchanged.
  const creditRepayments = transfers.filter((transfer) => {
    const from = accountById.get(transfer.fromAccountId);
    const to = accountById.get(transfer.toAccountId);
    return Boolean(from && to && to.kind === 'credit' && from.kind !== 'credit');
  });

  const monthTotals = new Map<string, FinanceMonthTotal>();
  const ownerTimezone = await resolveOwnerTimezone(db, userId);
  const todayExpenseBase = computeTodayExpenseBase(isoDateInTimeZone(new Date(), ownerTimezone), {
    transactions,
    creditRepayments,
  });
  const ensureMonth = (key: string): FinanceMonthTotal => {
    const existing = monthTotals.get(key);
    if (existing) return existing;
    const row: FinanceMonthTotal = {
      month: key,
      incomeBase: '0.00',
      expenseBase: '0.00',
      netBase: '0.00',
      incomeCount: 0,
      expenseCount: 0,
    };
    monthTotals.set(key, row);
    return row;
  };

  for (const transaction of transactions) {
    const row = ensureMonth(monthOf(transaction.occurredOn));
    if (transaction.kind === 'income') {
      row.incomeBase = decimal(row.incomeBase).plus(transaction.baseAmount).toFixed(2);
      row.incomeCount += 1;
    } else {
      row.expenseBase = decimal(row.expenseBase).plus(transaction.baseAmount).toFixed(2);
      row.expenseCount += 1;
    }
    row.netBase = decimal(row.incomeBase).minus(row.expenseBase).toFixed(2);
  }

  for (const transfer of creditRepayments) {
    const row = ensureMonth(monthOf(transfer.occurredOn));
    row.expenseBase = decimal(row.expenseBase).plus(transfer.fromBaseAmount).toFixed(2);
    row.expenseCount += 1;
    row.netBase = decimal(row.incomeBase).minus(row.expenseBase).toFixed(2);
  }

  const months: FinanceMonthTotal[] = [];
  for (let index = query.months - 1; index >= 0; index -= 1) {
    const key = shiftMonth(month, -index);
    months.push(
      monthTotals.get(key) ?? {
        month: key,
        incomeBase: '0.00',
        expenseBase: '0.00',
        netBase: '0.00',
        incomeCount: 0,
        expenseCount: 0,
      },
    );
  }

  const selected: FinanceMonthTotal = {
    month,
    incomeBase: '0.00',
    expenseBase: '0.00',
    netBase: '0.00',
    incomeCount: 0,
    expenseCount: 0,
  };
  for (const transaction of transactions) {
    if (!inSelectedRange(transaction.occurredOn)) continue;
    if (transaction.kind === 'income') {
      selected.incomeBase = decimal(selected.incomeBase).plus(transaction.baseAmount).toFixed(2);
      selected.incomeCount += 1;
    } else {
      selected.expenseBase = decimal(selected.expenseBase).plus(transaction.baseAmount).toFixed(2);
      selected.expenseCount += 1;
    }
  }
  for (const transfer of creditRepayments) {
    if (!inSelectedRange(transfer.occurredOn)) continue;
    selected.expenseBase = decimal(selected.expenseBase).plus(transfer.fromBaseAmount).toFixed(2);
    selected.expenseCount += 1;
  }
  selected.netBase = decimal(selected.incomeBase).minus(selected.expenseBase).toFixed(2);

  const categoryTotals = new Map<string, FinanceCategoryTotal>();
  const categories = await db
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.userId, userId));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  for (const transaction of transactions) {
    if (!inSelectedRange(transaction.occurredOn)) continue;
    const category = transaction.categoryId ? categoryById.get(transaction.categoryId) : null;
    const key = category?.id ?? `uncategorized:${transaction.kind}`;
    const row =
      categoryTotals.get(key) ??
      ({
        categoryId: category?.id ?? null,
        name: category?.name ?? 'Без категории',
        kind: category?.kind ?? (transaction.kind === 'income' ? 'income' : 'expense'),
        amountBase: '0.00',
        count: 0,
      } satisfies FinanceCategoryTotal);
    row.amountBase = decimal(row.amountBase).plus(transaction.baseAmount).toFixed(2);
    row.count += 1;
    categoryTotals.set(key, row);
  }

  const selectedRepayments = creditRepayments.filter((transfer) =>
    inSelectedRange(transfer.occurredOn),
  );
  if (selectedRepayments.length > 0) {
    const amountBase = selectedRepayments.reduce(
      (total, transfer) => total.plus(decimal(transfer.fromBaseAmount)),
      new Decimal(0),
    );
    categoryTotals.set('credit_repayment', {
      categoryId: null,
      name: 'Погашение кредита',
      kind: 'expense',
      amountBase: amountBase.toFixed(2),
      count: selectedRepayments.length,
    });
  }

  let assetsBase = new Decimal(0);
  let liabilitiesBase = new Decimal(0);
  for (const row of accountBalances) {
    if (!row.account.includeInCapital) continue;
    if (row.account.kind === 'credit') {
      if (row.balanceBase.lt(0)) {
        liabilitiesBase = liabilitiesBase.plus(row.balanceBase.abs());
      } else {
        assetsBase = assetsBase.plus(row.balanceBase);
      }
    } else {
      assetsBase = assetsBase.plus(row.balanceBase);
    }
  }

  return {
    baseCurrency: 'BYN',
    month,
    incomeBase: selected.incomeBase,
    expenseBase: selected.expenseBase,
    netBase: selected.netBase,
    todayExpenseBase,
    assetsBase: assetsBase.toFixed(2),
    liabilitiesBase: liabilitiesBase.toFixed(2),
    netWorthBase: assetsBase.minus(liabilitiesBase).toFixed(2),
    accounts: accountBalances.map((row) => ({
      accountId: row.account.id,
      balance: row.balance.toFixed(2),
      balanceBase: row.balanceBase.toFixed(2),
    })),
    categories: [...categoryTotals.values()].sort((a, b) =>
      decimal(b.amountBase).comparedTo(a.amountBase),
    ),
    months,
  };
}
