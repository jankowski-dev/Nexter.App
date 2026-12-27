import {
  financeAccountsResponseSchema,
  financeCategoriesResponseSchema,
  financeCategorySuggestionsResponseSchema,
  financeCreditDrawdownResponseSchema,
  financeFxRatesResponseSchema,
  financeDashboardAccountsSchema,
  financeImportSchema,
  financeImportsResponseSchema,
  financeJournalResponseSchema,
  financeStatisticsResponseSchema,
  financeSummarySchema,
  financeTransactionSchema,
  financeTransactionsResponseSchema,
  financeTransfersResponseSchema,
  type FinanceAccountCreateRequest,
  type FinanceAccountUpdateRequest,
  type FinanceAccountsResponse,
  type FinanceCategoryCreateRequest,
  type FinanceCategoryUpdateRequest,
  type FinanceCategoriesResponse,
  type FinanceCategorySuggestionsResponse,
  type FinanceCreditDrawdownRequest,
  type FinanceCreditDrawdownResponse,
  type FinanceDashboardAccounts,
  type FinanceFxCurrency,
  type FinanceFxRateUpdateRequest,
  type FinanceFxRatesResponse,
  type FinanceImport,
  type FinanceImportRequest,
  type FinanceImportsResponse,
  type FinanceJournalResponse,
  type FinanceListQuery,
  type FinanceStatisticsPreset,
  type FinanceStatisticsResponse,
  type FinanceSummary,
  type FinanceTransaction,
  type FinanceTransactionCreateRequest,
  type FinanceTransactionUpdateRequest,
  type FinanceTransactionsResponse,
  type FinanceTransferCreateRequest,
  type FinanceTransfersResponse,
  type FinanceTransferUpdateRequest,
  type UpdateFinanceDashboardAccountsRequest,
} from '@nexter/contracts';
import { apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchFinanceSummary(
  params: {
    month?: string;
    months?: number;
    from?: string;
    to?: string;
    all?: boolean;
  } = {},
): Promise<FinanceSummary> {
  return apiFetch(`/api/v1/finance/summary${queryString(params)}`, {}, financeSummarySchema);
}

export async function fetchFinanceStatistics(params: {
  preset: FinanceStatisticsPreset;
  anchor?: string;
}): Promise<FinanceStatisticsResponse> {
  return apiFetch(
    `/api/v1/finance/statistics${queryString(params)}`,
    {},
    financeStatisticsResponseSchema,
  );
}

export async function fetchFinanceAccounts(): Promise<FinanceAccountsResponse> {
  return apiFetch('/api/v1/finance/accounts', {}, financeAccountsResponseSchema);
}

export async function fetchFinanceDashboardAccounts(): Promise<FinanceDashboardAccounts> {
  return apiFetch('/api/v1/finance/dashboard-accounts', {}, financeDashboardAccountsSchema);
}

export async function updateFinanceDashboardAccounts(
  body: UpdateFinanceDashboardAccountsRequest,
): Promise<FinanceDashboardAccounts> {
  return apiPatch('/api/v1/finance/dashboard-accounts', body, financeDashboardAccountsSchema);
}

export async function createFinanceAccount(
  body: FinanceAccountCreateRequest,
): Promise<FinanceAccountsResponse['accounts'][number]> {
  return apiPost(
    '/api/v1/finance/accounts',
    body,
    financeAccountsResponseSchema.shape.accounts.element,
  );
}

export async function updateFinanceAccount(
  id: string,
  body: FinanceAccountUpdateRequest,
): Promise<FinanceAccountsResponse['accounts'][number]> {
  return apiPatch(
    `/api/v1/finance/accounts/${id}`,
    body,
    financeAccountsResponseSchema.shape.accounts.element,
  );
}

export async function fetchFinanceFxRates(): Promise<FinanceFxRatesResponse> {
  return apiFetch('/api/v1/finance/rates', {}, financeFxRatesResponseSchema);
}

export async function refreshFinanceFxRates(): Promise<FinanceFxRatesResponse> {
  return apiPost('/api/v1/finance/rates/refresh', {}, financeFxRatesResponseSchema);
}

export async function updateFinanceFxRate(
  currency: FinanceFxCurrency,
  body: FinanceFxRateUpdateRequest,
): Promise<FinanceFxRatesResponse> {
  return apiPatch(`/api/v1/finance/rates/${currency}`, body, financeFxRatesResponseSchema);
}

export async function resetFinanceFxRate(
  currency: FinanceFxCurrency,
): Promise<FinanceFxRatesResponse> {
  return apiPost(`/api/v1/finance/rates/${currency}/reset`, {}, financeFxRatesResponseSchema);
}

export async function fetchFinanceCategories(): Promise<FinanceCategoriesResponse> {
  return apiFetch('/api/v1/finance/categories', {}, financeCategoriesResponseSchema);
}

export async function fetchFinanceCategorySuggestions(
  kind: 'expense' | 'income',
  limit = 5,
): Promise<FinanceCategorySuggestionsResponse> {
  return apiFetch(
    `/api/v1/finance/categories/suggestions?kind=${kind}&limit=${limit}`,
    {},
    financeCategorySuggestionsResponseSchema,
  );
}

export async function createFinanceCategory(
  body: FinanceCategoryCreateRequest,
): Promise<FinanceCategoriesResponse['categories'][number]> {
  return apiPost(
    '/api/v1/finance/categories',
    body,
    financeCategoriesResponseSchema.shape.categories.element,
  );
}

export async function updateFinanceCategory(
  id: string,
  body: FinanceCategoryUpdateRequest,
): Promise<FinanceCategoriesResponse['categories'][number]> {
  return apiPatch(
    `/api/v1/finance/categories/${id}`,
    body,
    financeCategoriesResponseSchema.shape.categories.element,
  );
}

export async function fetchFinanceTransactions(
  params: Partial<FinanceListQuery> = {},
): Promise<FinanceTransactionsResponse> {
  return apiFetch(
    `/api/v1/finance/transactions${queryString(params)}`,
    {},
    financeTransactionsResponseSchema,
  );
}

export async function createFinanceTransaction(
  body: FinanceTransactionCreateRequest,
): Promise<FinanceTransaction> {
  return apiPost('/api/v1/finance/transactions', body, financeTransactionSchema);
}

export async function updateFinanceTransaction(
  id: string,
  body: FinanceTransactionUpdateRequest,
): Promise<FinanceTransaction> {
  return apiPatch(`/api/v1/finance/transactions/${id}`, body, financeTransactionSchema);
}

export async function fetchFinanceTransfers(
  params: Partial<FinanceListQuery> = {},
): Promise<FinanceTransfersResponse> {
  return apiFetch(
    `/api/v1/finance/transfers${queryString(params)}`,
    {},
    financeTransfersResponseSchema,
  );
}

export async function createFinanceTransfer(
  body: FinanceTransferCreateRequest,
): Promise<FinanceTransfersResponse['transfers'][number]> {
  return apiPost(
    '/api/v1/finance/transfers',
    body,
    financeTransfersResponseSchema.shape.transfers.element,
  );
}

export async function updateFinanceTransfer(
  id: string,
  body: FinanceTransferUpdateRequest,
): Promise<FinanceTransfersResponse['transfers'][number]> {
  return apiPatch(
    `/api/v1/finance/transfers/${id}`,
    body,
    financeTransfersResponseSchema.shape.transfers.element,
  );
}

export async function fetchFinanceJournal(
  params: Partial<FinanceListQuery> = {},
): Promise<FinanceJournalResponse> {
  return apiFetch(
    `/api/v1/finance/journal${queryString(params)}`,
    {},
    financeJournalResponseSchema,
  );
}

export async function previewFinanceImport(body: FinanceImportRequest): Promise<FinanceImport> {
  return apiPost('/api/v1/finance/import/preview', body, financeImportSchema);
}

export async function commitFinanceImport(id: string): Promise<FinanceImport> {
  return apiPost(`/api/v1/finance/import/${id}/commit`, {}, financeImportSchema);
}

export async function rollbackFinanceImport(id: string): Promise<FinanceImport> {
  return apiPost(`/api/v1/finance/import/${id}/rollback`, {}, financeImportSchema);
}

export async function fetchFinanceImports(): Promise<FinanceImportsResponse> {
  return apiFetch('/api/v1/finance/imports', {}, financeImportsResponseSchema);
}

export async function createFinanceCreditDrawdown(
  body: FinanceCreditDrawdownRequest,
): Promise<FinanceCreditDrawdownResponse> {
  return apiPost('/api/v1/finance/credits/drawdown', body, financeCreditDrawdownResponseSchema);
}
