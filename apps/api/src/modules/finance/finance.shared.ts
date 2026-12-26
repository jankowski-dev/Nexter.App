import { BadRequestException, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  financeAccounts,
  financeCategories,
  financeTransactions,
  financeTransfers,
  type DbExecutor,
  type FinanceAccount,
  type FinanceCategory,
} from '@nexter/db';
import { Decimal, decimal } from '../../shared/money/decimal';
import { roundFinanceAmount } from './finance-money';
import type { BalanceRow } from './finance.types';

export async function requireAccount(
  db: DbExecutor,
  userId: string,
  id: string,
  allowArchived = false,
): Promise<FinanceAccount> {
  const [account] = await db
    .select()
    .from(financeAccounts)
    .where(and(eq(financeAccounts.id, id), eq(financeAccounts.userId, userId)))
    .limit(1);

  if (!account) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Account not found' });
  }
  if (account.archivedAt && !allowArchived) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Account is archived',
    });
  }

  return account;
}

export async function requireCategory(
  db: DbExecutor,
  userId: string,
  id: string,
  allowArchived = false,
): Promise<FinanceCategory> {
  const [category] = await db
    .select()
    .from(financeCategories)
    .where(and(eq(financeCategories.id, id), eq(financeCategories.userId, userId)))
    .limit(1);

  if (!category) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Category not found' });
  }
  if (category.archivedAt && !allowArchived) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Category is archived',
    });
  }

  return category;
}

export async function balances(db: DbExecutor, userId: string): Promise<BalanceRow[]> {
  const [accounts, transactions, transfers] = await Promise.all([
    db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId)),
    db
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.userId, userId), isNull(financeTransactions.archivedAt))),
    db
      .select()
      .from(financeTransfers)
      .where(and(eq(financeTransfers.userId, userId), isNull(financeTransfers.archivedAt))),
  ]);

  const balanceMap = new Map<string, Decimal>();
  for (const account of accounts) {
    balanceMap.set(account.id, decimal(account.openingBalance));
  }
  for (const transaction of transactions) {
    const current = balanceMap.get(transaction.accountId) ?? new Decimal(0);
    balanceMap.set(
      transaction.accountId,
      transaction.kind === 'income'
        ? current.plus(transaction.amount)
        : current.minus(transaction.amount),
    );
  }
  for (const transfer of transfers) {
    const from = balanceMap.get(transfer.fromAccountId) ?? new Decimal(0);
    const to = balanceMap.get(transfer.toAccountId) ?? new Decimal(0);
    balanceMap.set(transfer.fromAccountId, from.minus(transfer.fromAmount));
    balanceMap.set(transfer.toAccountId, to.plus(transfer.toAmount));
  }

  return accounts
    .map((account) => {
      const balance = balanceMap.get(account.id) ?? new Decimal(0);
      return {
        account,
        balance,
        balanceBase: decimal(roundFinanceAmount(balance.mul(account.fxRate))),
      };
    })
    .sort(
      (a, b) =>
        a.account.sortOrder - b.account.sortOrder || a.account.name.localeCompare(b.account.name),
    );
}
