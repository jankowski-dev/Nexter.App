import { BadRequestException, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, ilike, isNull, lte, or } from 'drizzle-orm';
import { financeTransactions, type Database } from '@nexter/db';
import type {
  FinanceListQuery,
  FinanceTransaction as FinanceTransactionContract,
  FinanceTransactionCreateRequest,
  FinanceTransactionsResponse,
  FinanceTransactionUpdateRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { decimal } from '../../shared/money/decimal';
import { financeBaseAmount } from './finance-money';
import { requireAccount, requireCategory } from './finance.shared';
import { type FinanceMeta, toTransaction } from './finance.types';

export async function listTransactions(
  db: Database,
  userId: string,
  query: FinanceListQuery,
): Promise<FinanceTransactionsResponse> {
  if (
    query.kind === 'exchange' ||
    query.kind === 'card_topup' ||
    query.kind === 'credit' ||
    query.kind === 'other'
  ) {
    return { transactions: [] };
  }

  const conditions = [eq(financeTransactions.userId, userId)];
  if (!query.includeArchived) conditions.push(isNull(financeTransactions.archivedAt));
  if (query.from) conditions.push(gte(financeTransactions.occurredOn, query.from));
  if (query.to) conditions.push(lte(financeTransactions.occurredOn, query.to));
  if (query.accountId) conditions.push(eq(financeTransactions.accountId, query.accountId));
  if (query.categoryId) conditions.push(eq(financeTransactions.categoryId, query.categoryId));
  if (query.kind === 'income' || query.kind === 'expense') {
    conditions.push(eq(financeTransactions.kind, query.kind));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(financeTransactions.title, pattern),
        ilike(financeTransactions.description, pattern),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(financeTransactions)
    .where(and(...conditions))
    .orderBy(desc(financeTransactions.occurredOn), desc(financeTransactions.createdAt))
    .limit(query.limit);

  return { transactions: rows.map(toTransaction) };
}

export async function createTransaction(
  db: Database,
  audit: AuditService,
  userId: string,
  input: FinanceTransactionCreateRequest,
  meta: FinanceMeta,
): Promise<FinanceTransactionContract> {
  const account = await requireAccount(db, userId, input.accountId);
  const category = input.categoryId ? await requireCategory(db, userId, input.categoryId) : null;

  if (category && category.kind !== input.kind) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Category kind does not match transaction kind',
    });
  }

  const baseAmount = financeBaseAmount(input.amount, account.fxRate);

  const [created] = await db
    .insert(financeTransactions)
    .values({
      userId,
      kind: input.kind,
      occurredOn: input.occurredOn,
      accountId: account.id,
      categoryId: category?.id ?? null,
      amount: input.amount,
      currency: account.currency,
      fxRate: account.fxRate,
      baseAmount,
      title: input.title,
      description: input.description ?? null,
    })
    .returning();

  if (!created) throw new Error('Failed to create finance transaction');

  await audit.log(
    {
      userId,
      action: 'finance.transaction_created',
      entityType: 'finance_transaction',
      entityId: created.id,
      after: {
        kind: created.kind,
        amount: created.amount,
        currency: created.currency,
        accountId: created.accountId,
        categoryId: created.categoryId,
        occurredOn: created.occurredOn,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toTransaction(created);
}

export async function updateTransaction(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  input: FinanceTransactionUpdateRequest,
  meta: FinanceMeta,
): Promise<FinanceTransactionContract> {
  const [existing] = await db
    .select()
    .from(financeTransactions)
    .where(and(eq(financeTransactions.id, id), eq(financeTransactions.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Transaction not found' });
  }

  const accountChanged = input.accountId !== undefined && input.accountId !== existing.accountId;
  const amountChanged = input.amount !== undefined && !decimal(input.amount).eq(existing.amount);
  const account =
    accountChanged || amountChanged
      ? await requireAccount(
          db,
          userId,
          input.accountId ?? existing.accountId,
          !accountChanged && !amountChanged,
        )
      : null;
  const categoryId = input.categoryId === undefined ? existing.categoryId : input.categoryId;
  const categoryChanged =
    input.categoryId !== undefined && input.categoryId !== existing.categoryId;
  const category = categoryId
    ? await requireCategory(db, userId, categoryId, !categoryChanged)
    : null;
  const kind = input.kind ?? existing.kind;

  if (category && category.kind !== kind) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Category kind does not match transaction kind',
    });
  }

  const baseAmount = account
    ? financeBaseAmount(input.amount ?? existing.amount, account.fxRate)
    : existing.baseAmount;

  const [updated] = await db
    .update(financeTransactions)
    .set({
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.occurredOn !== undefined ? { occurredOn: input.occurredOn } : {}),
      ...(account ? { accountId: account.id } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(account ? { currency: account.currency, fxRate: account.fxRate, baseAmount } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(financeTransactions.id, id))
    .returning();

  if (!updated) throw new Error('Failed to update finance transaction');

  await audit.log(
    {
      userId,
      action: 'finance.transaction_updated',
      entityType: 'finance_transaction',
      entityId: id,
      before: {
        amount: existing.amount,
        kind: existing.kind,
        accountId: existing.accountId,
        categoryId: existing.categoryId,
        archivedAt: existing.archivedAt,
      },
      after: {
        amount: updated.amount,
        kind: updated.kind,
        accountId: updated.accountId,
        categoryId: updated.categoryId,
        archivedAt: updated.archivedAt,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toTransaction(updated);
}
