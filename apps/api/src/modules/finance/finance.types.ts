import { ConflictException } from '@nestjs/common';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/db';
import type {
  FinanceTransaction as FinanceTransactionContract,
  FinanceTransfer as FinanceTransferContract,
} from '@nexter/contracts';
import type { Decimal } from '../../shared/money/decimal';

export interface FinanceMeta {
  ip?: string;
  userAgent?: string;
}

export interface BalanceRow {
  account: FinanceAccount;
  balance: Decimal;
  balanceBase: Decimal;
}

export function rethrowUnique(error: unknown, message: string): never {
  const candidate =
    typeof error === 'object' && error !== null
      ? (error as { code?: string; cause?: { code?: string } })
      : null;
  if (candidate?.code === '23505' || candidate?.cause?.code === '23505') {
    throw new ConflictException({ code: 'CONFLICT', message });
  }
  throw error;
}

export function toAccount(row: FinanceAccount) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    currency: row.currency,
    openingBalance: row.openingBalance,
    openingDate: row.openingDate,
    fxRate: row.fxRate,
    creditLimit: row.creditLimit,
    includeInCapital: row.includeInCapital,
    sortOrder: row.sortOrder,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toCategory(row: FinanceCategory) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    color: row.color,
    icon: row.icon,
    sortOrder: row.sortOrder,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTransaction(row: FinanceTransaction): FinanceTransactionContract {
  return {
    id: row.id,
    kind: row.kind,
    occurredOn: row.occurredOn,
    accountId: row.accountId,
    categoryId: row.categoryId,
    amount: row.amount,
    currency: row.currency,
    fxRate: row.fxRate,
    baseAmount: row.baseAmount,
    title: row.title,
    description: row.description,
    source: row.source,
    sourceId: row.sourceId,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTransfer(row: FinanceTransfer): FinanceTransferContract {
  return {
    id: row.id,
    kind: row.kind,
    occurredOn: row.occurredOn,
    fromAccountId: row.fromAccountId,
    toAccountId: row.toAccountId,
    fromAmount: row.fromAmount,
    toAmount: row.toAmount,
    fromCurrency: row.fromCurrency,
    toCurrency: row.toCurrency,
    fxRate: row.fxRate,
    fromBaseAmount: row.fromBaseAmount,
    toBaseAmount: row.toBaseAmount,
    description: row.description,
    source: row.source,
    sourceId: row.sourceId,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
