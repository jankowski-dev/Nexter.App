import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '@nexter/db';
import type {
  FinanceAccountCreateRequest,
  FinanceAccountUpdateRequest,
  FinanceAccountWithBalance,
  FinanceAccountsResponse,
  FinanceCategoryCreateRequest,
  FinanceCategoryUpdateRequest,
  FinanceCategoriesResponse,
  FinanceCreditDrawdownRequest,
  FinanceCreditDrawdownResponse,
  FinanceDashboardAccounts,
  FinanceJournalResponse,
  FinanceListQuery,
  FinanceStatisticsQuery,
  FinanceStatisticsResponse,
  FinanceSummary,
  FinanceSummaryQuery,
  FinanceTransaction as FinanceTransactionContract,
  FinanceTransactionCreateRequest,
  FinanceTransactionUpdateRequest,
  FinanceTransactionsResponse,
  FinanceTransfer as FinanceTransferContract,
  FinanceTransferCreateRequest,
  FinanceTransfersResponse,
  FinanceTransferUpdateRequest,
  UpdateFinanceDashboardAccountsRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import {
  createAccount,
  creditDrawdown,
  getDashboardAccounts,
  listAccounts,
  updateAccount,
  updateDashboardAccounts,
} from './finance.accounts';
import {
  categorySuggestions,
  createCategory,
  listCategories,
  updateCategory,
} from './finance.categories';
import { journal } from './finance.journal';
import { statistics, summary } from './finance.summary';
import { createTransaction, listTransactions, updateTransaction } from './finance.transactions';
import { createTransfer, listTransfers, updateTransfer } from './finance.transfers';
import type { FinanceMeta } from './finance.types';

export { computeTodayExpenseBase } from './finance.summary';

@Injectable()
export class FinanceService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async listAccounts(userId: string): Promise<FinanceAccountsResponse> {
    return listAccounts(this.db, userId);
  }

  async getDashboardAccounts(userId: string): Promise<FinanceDashboardAccounts> {
    return getDashboardAccounts(this.db, userId);
  }

  async updateDashboardAccounts(
    userId: string,
    input: UpdateFinanceDashboardAccountsRequest,
    meta: FinanceMeta,
  ): Promise<FinanceDashboardAccounts> {
    return updateDashboardAccounts(this.db, this.audit, userId, input, meta);
  }

  async createAccount(
    userId: string,
    input: FinanceAccountCreateRequest,
    meta: FinanceMeta,
  ): Promise<FinanceAccountWithBalance> {
    return createAccount(this.db, this.audit, userId, input, meta);
  }

  async updateAccount(
    userId: string,
    id: string,
    input: FinanceAccountUpdateRequest,
    meta: FinanceMeta,
  ): Promise<FinanceAccountWithBalance> {
    return updateAccount(this.db, this.audit, userId, id, input, meta);
  }

  async listCategories(userId: string): Promise<FinanceCategoriesResponse> {
    return listCategories(this.db, userId);
  }

  async categorySuggestions(
    userId: string,
    kind: 'income' | 'expense',
    limit: number,
  ): Promise<FinanceCategoriesResponse> {
    return categorySuggestions(this.db, userId, kind, limit);
  }

  async createCategory(userId: string, input: FinanceCategoryCreateRequest, meta: FinanceMeta) {
    return createCategory(this.db, this.audit, userId, input, meta);
  }

  async updateCategory(
    userId: string,
    id: string,
    input: FinanceCategoryUpdateRequest,
    meta: FinanceMeta,
  ) {
    return updateCategory(this.db, this.audit, userId, id, input, meta);
  }

  async listTransactions(
    userId: string,
    query: FinanceListQuery,
  ): Promise<FinanceTransactionsResponse> {
    return listTransactions(this.db, userId, query);
  }

  async createTransaction(
    userId: string,
    input: FinanceTransactionCreateRequest,
    meta: FinanceMeta,
  ): Promise<FinanceTransactionContract> {
    return createTransaction(this.db, this.audit, userId, input, meta);
  }

  async updateTransaction(
    userId: string,
    id: string,
    input: FinanceTransactionUpdateRequest,
    meta: FinanceMeta,
  ): Promise<FinanceTransactionContract> {
    return updateTransaction(this.db, this.audit, userId, id, input, meta);
  }

  async listTransfers(userId: string, query: FinanceListQuery): Promise<FinanceTransfersResponse> {
    return listTransfers(this.db, userId, query);
  }

  async journal(userId: string, query: FinanceListQuery): Promise<FinanceJournalResponse> {
    return journal(this.db, userId, query);
  }

  async createTransfer(
    userId: string,
    input: FinanceTransferCreateRequest,
    meta: FinanceMeta,
  ): Promise<FinanceTransferContract> {
    return createTransfer(this.db, this.audit, userId, input, meta);
  }

  async updateTransfer(
    userId: string,
    id: string,
    input: FinanceTransferUpdateRequest,
    meta: FinanceMeta,
  ): Promise<FinanceTransferContract> {
    return updateTransfer(this.db, this.audit, userId, id, input, meta);
  }

  async statistics(
    userId: string,
    query: FinanceStatisticsQuery,
  ): Promise<FinanceStatisticsResponse> {
    return statistics(this.db, userId, query);
  }

  async summary(userId: string, query: FinanceSummaryQuery): Promise<FinanceSummary> {
    return summary(this.db, userId, query);
  }

  async creditDrawdown(
    userId: string,
    input: FinanceCreditDrawdownRequest,
    meta: FinanceMeta,
  ): Promise<FinanceCreditDrawdownResponse> {
    return creditDrawdown(this.db, this.audit, userId, input, meta);
  }
}
