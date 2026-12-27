import {
  accountsResponseSchema,
  assetsResponseSchema,
  manualTransactionResponseSchema,
  portfolioAssetDetailSchema,
  portfolioTokenSummariesResponseSchema,
  positionsResponseSchema,
  reportsResponseSchema,
  statisticsResponseSchema,
  tradeGroupDetailSchema,
  tradeGroupsResponseSchema,
  tradeGroupVisibilityResponseSchema,
  transactionsPageResponseSchema,
  watchlistChartResponseSchema,
  type AccountsResponse,
  type AssetsResponse,
  type ManualTransactionRequest,
  type ManualTransactionResponse,
  type PortfolioAssetDetail,
  type PortfolioTokenSummariesResponse,
  type PositionsResponse,
  type ReportsResponse,
  type StatisticsPreset,
  type StatisticsResponse,
  type TradeGroupDetail,
  type TradeGroupListQuery,
  type TradeGroupProtectionRequest,
  type TradeGroupSellRequest,
  type TradeGroupsResponse,
  type TradeGroupVisibilityRequest,
  type TradeGroupVisibilityResponse,
  type TransactionsListQuery,
  type TransactionsPageResponse,
  type WatchlistChartResponse,
} from '@nexter/contracts';
import { ApiError, apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchPortfolioTokenSummaries(): Promise<PortfolioTokenSummariesResponse> {
  return apiFetch('/api/v1/portfolio/token-summaries', {}, portfolioTokenSummariesResponseSchema);
}

export async function fetchPositions(): Promise<PositionsResponse> {
  return apiFetch('/api/v1/positions', {}, positionsResponseSchema);
}

export async function fetchAccounts(): Promise<AccountsResponse> {
  return apiFetch('/api/v1/accounts', {}, accountsResponseSchema);
}

export async function fetchAssets(): Promise<AssetsResponse> {
  return apiFetch('/api/v1/assets', {}, assetsResponseSchema);
}

export async function fetchReports(from?: string, to?: string): Promise<ReportsResponse> {
  return apiFetch(`/api/v1/reports${queryString({ from, to })}`, {}, reportsResponseSchema);
}

export async function fetchCryptoStatistics(preset: StatisticsPreset): Promise<StatisticsResponse> {
  return apiFetch(
    `/api/v1/reports/statistics${queryString({ preset })}`,
    {},
    statisticsResponseSchema,
  );
}

export async function fetchTradeGroups(
  params: Partial<TradeGroupListQuery> = {},
): Promise<TradeGroupsResponse> {
  return apiFetch(`/api/v1/trade-groups${queryString(params)}`, {}, tradeGroupsResponseSchema);
}

export async function fetchTradeGroup(id: string): Promise<TradeGroupDetail> {
  return apiFetch(`/api/v1/trade-groups/${id}`, {}, tradeGroupDetailSchema);
}

export async function updateTradeGroupVisibility(
  body: TradeGroupVisibilityRequest,
): Promise<TradeGroupVisibilityResponse> {
  return apiPatch('/api/v1/trade-groups/visibility', body, tradeGroupVisibilityResponseSchema);
}

/** Close a sub-cent dust remainder with an audited zero-proceeds write-off. */
export async function writeOffTradeGroupDust(id: string): Promise<TradeGroupDetail> {
  return apiPost(`/api/v1/trade-groups/${id}/write-off-dust`, {}, tradeGroupDetailSchema);
}

export async function updateTradeGroupNotes(
  id: string,
  notes: string | null,
): Promise<TradeGroupDetail> {
  return apiPatch(`/api/v1/trade-groups/${id}`, { notes }, tradeGroupDetailSchema);
}

export async function sellTradeGroup(
  id: string,
  body: TradeGroupSellRequest,
  idempotencyKey?: string,
): Promise<TradeGroupDetail> {
  return apiFetch(
    `/api/v1/trade-groups/${id}/sells`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    },
    tradeGroupDetailSchema,
  );
}

export async function fetchPortfolioAsset(id: string): Promise<PortfolioAssetDetail> {
  return apiFetch(`/api/v1/portfolio/assets/${id}`, {}, portfolioAssetDetailSchema);
}

export async function fetchPortfolioAssetChart(
  assetId: string,
  days: number,
): Promise<WatchlistChartResponse> {
  return apiFetch(
    `/api/v1/portfolio/assets/${assetId}/chart${queryString({ days })}`,
    {},
    watchlistChartResponseSchema,
  );
}

export async function setPrice(assetId: string, priceUsd: string): Promise<void> {
  await apiPost(`/api/v1/prices/${assetId}`, { priceUsd });
}

export async function createManualTransaction(
  body: ManualTransactionRequest,
  idempotencyKey: string = crypto.randomUUID(),
  tradeSource?: string,
): Promise<ManualTransactionResponse> {
  return apiFetch(
    '/api/v1/transactions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
        'x-intent-id': idempotencyKey,
        ...(tradeSource ? { 'x-trade-source': tradeSource } : {}),
      },
      body: JSON.stringify(body),
    },
    manualTransactionResponseSchema,
  );
}

export async function fetchTransactions(
  params: Partial<TransactionsListQuery> = {},
): Promise<TransactionsPageResponse> {
  return apiFetch(`/api/v1/transactions${queryString(params)}`, {}, transactionsPageResponseSchema);
}

export async function downloadExport(
  dataset: 'transactions' | 'positions' | 'trade-groups',
  format: 'csv' | 'json',
  period: { from?: string; to?: string } = {},
): Promise<void> {
  const response = await fetch(
    `/api/v1/export/${dataset}.${format}${queryString({ from: period.from, to: period.to })}`,
    {
      credentials: 'include',
      headers: { Accept: '*/*' },
    },
  );

  if (!response.ok) {
    throw new ApiError('EXPORT_FAILED', 'Не удалось скачать экспорт');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const fileName = disposition.match(/filename="([^"]+)"/)?.[1] ?? `nexter-${dataset}.${format}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function updateTradeGroupProtection(
  id: string,
  body: TradeGroupProtectionRequest,
): Promise<TradeGroupDetail> {
  return apiPatch(`/api/v1/trade-groups/${id}/protection`, body, tradeGroupDetailSchema);
}
