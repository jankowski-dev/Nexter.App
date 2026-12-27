import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, or } from 'drizzle-orm';
import {
  financeAccounts,
  financeDashboardAccounts,
  financeTransactions,
  financeTransfers,
  type Database,
  type FinanceAccount,
} from '@nexter/db';
import type {
  FinanceAccountCreateRequest,
  FinanceAccountUpdateRequest,
  FinanceAccountWithBalance,
  FinanceAccountsResponse,
  FinanceCreditDrawdownRequest,
  FinanceCreditDrawdownResponse,
  FinanceDashboardAccounts,
  UpdateFinanceDashboardAccountsRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { decimal } from '../../shared/money/decimal';
import { financeBaseAmount } from './finance-money';
import { balances, requireAccount } from './finance.shared';
import { insertTransfer } from './finance.transfers';
import { type FinanceMeta, rethrowUnique, toAccount } from './finance.types';

export async function listAccounts(db: Database, userId: string): Promise<FinanceAccountsResponse> {
  const accountBalances = await balances(db, userId);
  return {
    accounts: accountBalances.map((row) => ({
      ...toAccount(row.account),
      balance: row.balance.toFixed(2),
      balanceBase: row.balanceBase.toFixed(2),
    })),
  };
}

export async function getDashboardAccounts(
  db: Database,
  userId: string,
): Promise<FinanceDashboardAccounts> {
  const rows = await db
    .select({ accountId: financeDashboardAccounts.accountId })
    .from(financeDashboardAccounts)
    .where(eq(financeDashboardAccounts.userId, userId))
    .orderBy(financeDashboardAccounts.accountId);

  return { accountIds: rows.map((row) => row.accountId) };
}

export async function updateDashboardAccounts(
  db: Database,
  audit: AuditService,
  userId: string,
  input: UpdateFinanceDashboardAccountsRequest,
  meta: FinanceMeta,
): Promise<FinanceDashboardAccounts> {
  const before = await getDashboardAccounts(db, userId);
  const accountIds = [...new Set(input.accountIds)].sort();

  if (accountIds.length > 0) {
    const owned = await db
      .select({ id: financeAccounts.id })
      .from(financeAccounts)
      .where(and(eq(financeAccounts.userId, userId), inArray(financeAccounts.id, accountIds)));

    if (owned.length !== accountIds.length) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Finance account not found' });
    }
  }

  await db.transaction(async (tx) => {
    await tx.delete(financeDashboardAccounts).where(eq(financeDashboardAccounts.userId, userId));

    if (accountIds.length > 0) {
      await tx
        .insert(financeDashboardAccounts)
        .values(accountIds.map((accountId) => ({ userId, accountId })));
    }

    await audit.log(
      {
        userId,
        action: 'finance.dashboard_accounts_updated',
        entityType: 'finance_dashboard_accounts',
        entityId: userId,
        before: { accountIds: before.accountIds },
        after: { accountIds },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );
  });

  return { accountIds };
}

export async function createAccount(
  db: Database,
  audit: AuditService,
  userId: string,
  input: FinanceAccountCreateRequest,
  meta: FinanceMeta,
): Promise<FinanceAccountWithBalance> {
  let fxRate = '1';
  if (input.currency !== 'BYN') {
    if (!input.fxRate) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'A non-BYN account requires an fxRate',
      });
    }
    if (decimal(input.fxRate).lte(0)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'fxRate must be positive',
      });
    }
    fxRate = input.fxRate;
  }

  const [created] = await db
    .insert(financeAccounts)
    .values({
      userId,
      name: input.name,
      kind: input.kind,
      currency: input.currency,
      openingBalance: input.openingBalance ?? '0',
      openingDate: input.openingDate,
      fxRate,
      creditLimit: input.creditLimit ?? null,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning()
    .catch((error) => rethrowUnique(error, 'Account with this name already exists'));

  if (!created) throw new Error('Failed to create finance account');

  await audit.log(
    {
      userId,
      action: 'finance.account_created',
      entityType: 'finance_account',
      entityId: created.id,
      after: {
        name: created.name,
        kind: created.kind,
        currency: created.currency,
        openingBalance: created.openingBalance,
        fxRate: created.fxRate,
        creditLimit: created.creditLimit,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return {
    ...toAccount(created),
    balance: created.openingBalance,
    balanceBase: financeBaseAmount(created.openingBalance, created.fxRate),
  };
}

export async function updateAccount(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  input: FinanceAccountUpdateRequest,
  meta: FinanceMeta,
): Promise<FinanceAccountWithBalance> {
  const [existing] = await db
    .select()
    .from(financeAccounts)
    .where(and(eq(financeAccounts.id, id), eq(financeAccounts.userId, userId)))
    .limit(1);

  if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Account not found' });

  if (input.currency && input.currency !== existing.currency) {
    const [used] = await db
      .select({ id: financeTransactions.id })
      .from(financeTransactions)
      .where(and(eq(financeTransactions.userId, userId), eq(financeTransactions.accountId, id)))
      .limit(1);
    const [usedTransfer] = await db
      .select({ id: financeTransfers.id })
      .from(financeTransfers)
      .where(
        and(
          eq(financeTransfers.userId, userId),
          or(eq(financeTransfers.fromAccountId, id), eq(financeTransfers.toAccountId, id)),
        ),
      )
      .limit(1);

    if (used || usedTransfer) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Account currency cannot change while the account has transactions',
      });
    }
  }

  const targetCurrency = input.currency ?? existing.currency;
  if (
    targetCurrency !== existing.currency &&
    targetCurrency !== 'BYN' &&
    input.fxRate === undefined
  ) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Explicit fxRate is required when changing account currency',
    });
  }
  const targetFxRate = targetCurrency === 'BYN' ? '1' : (input.fxRate ?? existing.fxRate);

  const [updated] = await db
    .update(financeAccounts)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.openingBalance !== undefined ? { openingBalance: input.openingBalance } : {}),
      ...(input.openingDate !== undefined ? { openingDate: input.openingDate } : {}),
      fxRate: targetFxRate,
      ...(input.creditLimit !== undefined ? { creditLimit: input.creditLimit } : {}),
      ...(input.includeInCapital !== undefined ? { includeInCapital: input.includeInCapital } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(financeAccounts.id, id))
    .returning()
    .catch((error) => rethrowUnique(error, 'Account with this name already exists'));

  if (!updated) throw new Error('Failed to update finance account');

  await audit.log(
    {
      userId,
      action: 'finance.account_updated',
      entityType: 'finance_account',
      entityId: id,
      before: {
        name: existing.name,
        kind: existing.kind,
        currency: existing.currency,
        openingBalance: existing.openingBalance,
        fxRate: existing.fxRate,
        creditLimit: existing.creditLimit,
        includeInCapital: existing.includeInCapital,
        archivedAt: existing.archivedAt,
      },
      after: {
        name: updated.name,
        kind: updated.kind,
        currency: updated.currency,
        openingBalance: updated.openingBalance,
        fxRate: updated.fxRate,
        creditLimit: updated.creditLimit,
        includeInCapital: updated.includeInCapital,
        archivedAt: updated.archivedAt,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  const balance = (await balances(db, userId)).find((row) => row.account.id === id);

  return {
    ...toAccount(updated),
    balance: balance?.balance.toFixed(2) ?? updated.openingBalance,
    balanceBase: balance?.balanceBase.toFixed(2) ?? '0.00',
  };
}

export async function creditDrawdown(
  db: Database,
  audit: AuditService,
  userId: string,
  input: FinanceCreditDrawdownRequest,
  meta: FinanceMeta,
): Promise<FinanceCreditDrawdownResponse> {
  let credit: FinanceAccount;

  if (input.creditAccountId) {
    credit = await requireAccount(db, userId, input.creditAccountId);
    if (credit.kind !== 'credit') {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Selected account is not a credit account',
      });
    }
  } else {
    if (!input.name) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'A new credit account requires a name',
      });
    }
    const currency = input.currency ?? 'BYN';
    if (currency !== 'BYN' && !input.fxRate) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'A non-BYN credit account requires an fxRate',
      });
    }
    const [created] = await db
      .insert(financeAccounts)
      .values({
        userId,
        name: input.name,
        kind: 'credit',
        currency,
        openingBalance: '0',
        openingDate: input.occurredOn,
        fxRate: currency === 'BYN' ? '1' : (input.fxRate as string),
      })
      .returning();

    if (!created) throw new Error('Failed to create credit account');
    credit = created;

    await audit.log(
      {
        userId,
        action: 'finance.account_created',
        entityType: 'finance_account',
        entityId: created.id,
        after: {
          name: created.name,
          kind: created.kind,
          currency: created.currency,
          openingBalance: created.openingBalance,
          fxRate: created.fxRate,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { strict: true },
    );
  }

  if (input.destinationAccountId) {
    const destination = await requireAccount(db, userId, input.destinationAccountId);

    if (destination.id === credit.id || destination.kind === 'credit') {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Credit destination must be a non-credit account',
      });
    }

    const toAmount =
      input.destinationAmount ?? (destination.currency === credit.currency ? input.amount : null);

    if (!toAmount) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'destinationAmount is required when currencies differ',
      });
    }

    const transfer = await insertTransfer(
      db,
      audit,
      userId,
      {
        kind: 'credit',
        occurredOn: input.occurredOn,
        fromAccountId: credit.id,
        toAccountId: destination.id,
        fromAmount: input.amount,
        toAmount,
        description: input.description ?? 'Получение кредита',
      },
      credit,
      destination,
      meta,
    );

    const balance = (await balances(db, userId)).find((row) => row.account.id === credit.id);

    return {
      account: {
        ...toAccount(credit),
        balance: balance?.balance.toFixed(2) ?? '0.00',
        balanceBase: balance?.balanceBase.toFixed(2) ?? '0.00',
      },
      transfer,
    };
  }

  const [updated] = await db
    .update(financeAccounts)
    .set({
      openingBalance: decimal(credit.openingBalance).minus(input.amount).toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(financeAccounts.id, credit.id))
    .returning();

  if (!updated) throw new Error('Failed to increase credit debt');

  await audit.log(
    {
      userId,
      action: 'finance.credit_drawdown',
      entityType: 'finance_account',
      entityId: credit.id,
      before: { openingBalance: credit.openingBalance },
      after: {
        openingBalance: updated.openingBalance,
        amount: input.amount,
        destinationAccountId: null,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  const balance = (await balances(db, userId)).find((row) => row.account.id === credit.id);

  return {
    account: {
      ...toAccount(updated),
      balance: balance?.balance.toFixed(2) ?? updated.openingBalance,
      balanceBase: balance?.balanceBase.toFixed(2) ?? '0.00',
    },
    transfer: null,
  };
}
