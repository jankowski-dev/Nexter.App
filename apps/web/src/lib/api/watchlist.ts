import {
  watchlistChartResponseSchema,
  watchlistEntrySchema,
  watchlistGroupSchema,
  watchlistGroupsResponseSchema,
  watchlistResponseSchema,
  watchlistTokenSearchResultSchema,
  type WatchlistChartResponse,
  type WatchlistEntry,
  type WatchlistFromContractRequest,
  type WatchlistGroup,
  type WatchlistGroupCreateRequest,
  type WatchlistGroupUpdateRequest,
  type WatchlistGroupsResponse,
  type WatchlistResponse,
  type WatchlistTokenSearchQuery,
  type WatchlistTokenSearchResult,
  type WatchlistUpdateRequest,
} from '@nexter/contracts';
import { apiDelete, apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchWatchlist(
  includeArchived = false,
  cursor?: string,
  groupId?: string,
  limit = 50,
): Promise<WatchlistResponse> {
  return apiFetch(
    `/api/v1/watchlist${queryString({ includeArchived, cursor, groupId, limit })}`,
    {},
    watchlistResponseSchema,
  );
}

export async function fetchWatchlistChart(
  id: string,
  days: number,
): Promise<WatchlistChartResponse> {
  return apiFetch(
    `/api/v1/watchlist/${id}/chart${queryString({ days })}`,
    {},
    watchlistChartResponseSchema,
  );
}

export async function updateWatchlist(
  id: string,
  body: WatchlistUpdateRequest,
): Promise<WatchlistEntry> {
  return apiPatch(`/api/v1/watchlist/${id}`, body, watchlistEntrySchema);
}

export async function archiveWatchlist(id: string): Promise<void> {
  await apiDelete(`/api/v1/watchlist/${id}`);
}

export async function fetchWatchlistGroups(): Promise<WatchlistGroupsResponse> {
  return apiFetch('/api/v1/watchlist/groups', {}, watchlistGroupsResponseSchema);
}

export async function createWatchlistGroup(
  body: WatchlistGroupCreateRequest,
): Promise<WatchlistGroup> {
  return apiPost('/api/v1/watchlist/groups', body, watchlistGroupSchema);
}

export async function updateWatchlistGroup(
  id: string,
  body: WatchlistGroupUpdateRequest,
): Promise<WatchlistGroup> {
  return apiPatch(`/api/v1/watchlist/groups/${id}`, body, watchlistGroupSchema);
}

export async function deleteWatchlistGroup(id: string): Promise<void> {
  await apiDelete(`/api/v1/watchlist/groups/${id}`);
}

export async function searchWatchlistToken(
  query: WatchlistTokenSearchQuery,
): Promise<WatchlistTokenSearchResult> {
  return apiFetch(
    `/api/v1/watchlist/search${queryString(query)}`,
    {},
    watchlistTokenSearchResultSchema,
  );
}

export async function createWatchlistFromContract(
  body: WatchlistFromContractRequest,
): Promise<WatchlistEntry> {
  return apiPost('/api/v1/watchlist/from-contract', body, watchlistEntrySchema);
}
