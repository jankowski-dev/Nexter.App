import { BadRequestException, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, ilike, isNull, lte, or } from 'drizzle-orm';
import { financeTransfers, type Database, type FinanceAccount } from '@nexter/db';
import type {
  FinanceListQuery,
  FinanceTransfer as FinanceTransferContract,
  FinanceTransferCreateRequest,
  FinanceTransfersResponse,
  FinanceTransferUpdateRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { decimal } from '../../shared/money/decimal';
import { financeBaseAmount } from './finance-money';
import { requireAccount } from './finance.shared';
import { type FinanceMeta, toTransfer } from './finance.types';

export async function listTransfers(
  db: Database,
  userId: string,
  query: FinanceListQuery,
): Promise<FinanceTransfersResponse> {
  if (query.kind === 'income' || query.kind === 'expense') {
    return { transfers: [] };
  }

  const conditions = [eq(financeTransfers.userId, userId)];
  if (!query.includeArchived) conditions.push(isNull(financeTransfers.archivedAt));
  if (query.from) conditions.push(gte(financeTransfers.occurredOn, query.from));
  if (query.to) conditions.push(lte(financeTransfers.occurredOn, query.to));
  if (query.accountId) {
    conditions.push(
      or(
        eq(financeTransfers.fromAccountId, query.accountId),
        eq(financeTransfers.toAccountId, query.accountId),
      )!,
    );
  }
  if (
    query.kind === 'exchange' ||
    query.kind === 'card_topup' ||
    query.kind === 'credit' ||
    query.kind === 'other'
  ) {
    conditions.push(eq(financeTransfers.kind, query.kind));
  }
  if (query.search) {
    conditions.push(ilike(financeTransfers.description, `%${query.search}%`));
  }

  const rows = await db
    .select()
    .from(financeTransfers)
    .where(and(...conditions))
    .orderBy(desc(financeTransfers.occurredOn), desc(financeTransfers.createdAt))
    .limit(query.limit);

  return { transfers: rows.map(toTransfer) };
}

export async function createTransfer(
  db: Database,
  audit: AuditService,
  userId: string,
  input: FinanceTransferCreateRequest,
  meta: FinanceMeta,
): Promise<FinanceTransferContract> {
  const from = await requireAccount(db, userId, input.fromAccountId);
  const to = await requireAccount(db, userId, input.toAccountId);

  if (from.id === to.id) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Transfer accounts must differ',
    });
  }

  return insertTransfer(db, audit, userId, input, from, to, meta);
}

export async function updateTransfer(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  input: FinanceTransferUpdateRequest,
  meta: FinanceMeta,
): Promise<FinanceTransferContract> {
  const [existing] = await db
    .select()
    .from(financeTransfers)
    .where(and(eq(financeTransfers.id, id), eq(financeTransfers.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Transfer not found' });
  }

  const fromChanged =
    input.fromAccountId !== undefined && input.fromAccountId !== existing.fromAccountId;
  const toChanged = input.toAccountId !== undefined && input.toAccountId !== existing.toAccountId;
  const fromAmountChanged =
    input.fromAmount !== undefined && !decimal(input.fromAmount).eq(existing.fromAmount);
  const toAmountChanged =
    input.toAmount !== undefined && !decimal(input.toAmount).eq(existing.toAmount);
  const from = await requireAccount(
    db,
    userId,
    input.fromAccountId ?? existing.fromAccountId,
    !fromChanged && !fromAmountChanged,
  );
  const to = await requireAccount(
    db,
    userId,
    input.toAccountId ?? existing.toAccountId,
    !toChanged && !toAmountChanged,
  );

  if (from.id === to.id) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Transfer accounts must differ',
    });
  }

  const recalculate = fromChanged || toChanged || fromAmountChanged || toAmountChanged;
  const fromAmount = input.fromAmount ?? existing.fromAmount;
  const toAmount = input.toAmount ?? existing.toAmount;
  const fromBaseAmount = recalculate
    ? financeBaseAmount(fromAmount, from.fxRate)
    : existing.fromBaseAmount;
  const toBaseAmount = recalculate ? financeBaseAmount(toAmount, to.fxRate) : existing.toBaseAmount;
  const fxRate = recalculate ? decimal(toAmount).div(fromAmount).toFixed(8) : existing.fxRate;

  const [updated] = await db
    .update(financeTransfers)
    .set({
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.occurredOn !== undefined ? { occurredOn: input.occurredOn } : {}),
      ...(fromChanged ? { fromAccountId: from.id } : {}),
      ...(toChanged ? { toAccountId: to.id } : {}),
      ...(input.fromAmount !== undefined ? { fromAmount: input.fromAmount } : {}),
      ...(input.toAmount !== undefined ? { toAmount: input.toAmount } : {}),
      ...(recalculate
        ? {
            fromCurrency: from.currency,
            toCurrency: to.currency,
            fxRate,
            fromBaseAmount,
            toBaseAmount,
          }
        : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(financeTransfers.id, id))
    .returning();

  if (!updated) throw new Error('Failed to update finance transfer');

  await audit.log(
    {
      userId,
      action: 'finance.transfer_updated',
      entityType: 'finance_transfer',
      entityId: id,
      before: {
        fromAmount: existing.fromAmount,
        toAmount: existing.toAmount,
        fromAccountId: existing.fromAccountId,
        toAccountId: existing.toAccountId,
      },
      after: {
        fromAmount: updated.fromAmount,
        toAmount: updated.toAmount,
        fromAccountId: updated.fromAccountId,
        toAccountId: updated.toAccountId,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toTransfer(updated);
}

export async function insertTransfer(
  db: Database,
  audit: AuditService,
  userId: string,
  input: FinanceTransferCreateRequest,
  from: FinanceAccount,
  to: FinanceAccount,
  meta: FinanceMeta,
): Promise<FinanceTransferContract> {
  const fromBaseAmount = financeBaseAmount(input.fromAmount, from.fxRate);
  const toBaseAmount = financeBaseAmount(input.toAmount, to.fxRate);
  const fxRate = decimal(input.toAmount).div(input.fromAmount).toFixed(8);

  const [created] = await db
    .insert(financeTransfers)
    .values({
      userId,
      kind: input.kind,
      occurredOn: input.occurredOn,
      fromAccountId: from.id,
      toAccountId: to.id,
      fromAmount: input.fromAmount,
      toAmount: input.toAmount,
      fromCurrency: from.currency,
      toCurrency: to.currency,
      fxRate,
      fromBaseAmount,
      toBaseAmount,
      description: input.description ?? null,
    })
    .returning();

  if (!created) throw new Error('Failed to create finance transfer');

  await audit.log(
    {
      userId,
      action: 'finance.transfer_created',
      entityType: 'finance_transfer',
      entityId: created.id,
      after: {
        kind: created.kind,
        fromAccountId: created.fromAccountId,
        toAccountId: created.toAccountId,
        fromAmount: created.fromAmount,
        toAmount: created.toAmount,
        occurredOn: created.occurredOn,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toTransfer(created);
}
