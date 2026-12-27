import { fetchWatchlist } from '@/lib/api';
import type { WatchlistEntry } from '@nexter/contracts';

/**
 * Airy Signal "Рынок сегодня" shows at most 7 watchlist favorites.
 * The mock notes keep 7 even though `pages-dashboard.js` slices 8; both the
 * Dashboard tiles and the Trading overview must use this same order and limit.
 */
export const SIGNAL_MARKET_TODAY_LIMIT = 7;
export const SIGNAL_MARKET_FETCH_LIMIT = 12;

/** Favorites arrive from the API in watchlist order; keep that order, no 24h sorting. */
export function signalMarketTodayEntries(entries: readonly WatchlistEntry[]): WatchlistEntry[] {
  return entries.slice(0, SIGNAL_MARKET_TODAY_LIMIT);
}

export function signalMarketTodayQueryKey(defaultGroupId: string | null) {
  return ['signal-market-today', defaultGroupId] as const;
}

export function fetchSignalMarketToday(defaultGroupId: string | null) {
  return fetchWatchlist(false, undefined, defaultGroupId ?? undefined, SIGNAL_MARKET_FETCH_LIMIT);
}
