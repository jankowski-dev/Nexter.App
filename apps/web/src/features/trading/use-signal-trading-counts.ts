import { fetchReports, fetchTradeGroups, fetchTradingBots, fetchWatchlist } from '@/lib/api';
import { fetchAllOrders } from '../orders/signal-orders-query';
import { fetchAllTransactions } from '../journal/signal-journal-query';
import { fetchSandboxReplays, sandboxQueryKeys } from '../sandbox/sandbox-api';
import { useQuery } from '@tanstack/react-query';

export type SignalTradingCountKey = 'tokens' | 'orders' | 'journal' | 'robots' | 'sandbox';
export type SignalTradingCounts = Partial<Record<SignalTradingCountKey, number>>;

/** Accurate active watchlist total across every page (API limit is 100 per request). */
export async function fetchWatchlistTotalCount(): Promise<number> {
  let total = 0;
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const response = await fetchWatchlist(false, cursor, undefined, 100);
    total += response.data.length;
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return total;
}

/** Active trade groups (everything except closed), matching the Orders "Активные" filter. */
export async function fetchActiveOrdersCount(): Promise<number> {
  let total = 0;
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const response = await fetchTradeGroups({ view: 'active', limit: 100, cursor });
    total += response.data.length;
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return total;
}

/**
 * All owner operations count. The reports summary exposes `transactionsCount`
 * for the same transactions table the journal lists, in one aggregate request.
 */
export async function fetchJournalOperationsCount(): Promise<number> {
  const reports = await fetchReports();
  return reports.summary.transactionsCount;
}

/**
 * Shared counts for the Signal Trading tab bar. Each query reuses the same
 * cache key as its page where possible (bots, sandbox list prefix, journal).
 * Page-level explicit counts passed via `SignalPageFrame` win and skip that
 * query, so heavy page data is never fetched twice.
 */
function ownsCount(overrides: Partial<Record<string, number>> | undefined, key: string): boolean {
  return overrides !== undefined && Object.prototype.hasOwnProperty.call(overrides, key);
}

export function useSignalTradingCounts(
  overrides?: Partial<Record<string, number>>,
): SignalTradingCounts {
  const owns = {
    tokens: ownsCount(overrides, 'tokens'),
    orders: ownsCount(overrides, 'orders'),
    journal: ownsCount(overrides, 'journal'),
    robots: ownsCount(overrides, 'robots'),
    sandbox: ownsCount(overrides, 'sandbox'),
  };
  // Reuse a visited page's own cache without fetching it again.
  const cachedOrders = useQuery({
    queryKey: ['orders', 'all'],
    queryFn: fetchAllOrders,
    enabled: false,
    staleTime: 30_000,
  });
  const cachedJournal = useQuery({
    queryKey: ['journal', 'all'],
    queryFn: fetchAllTransactions,
    enabled: false,
    staleTime: 30_000,
  });
  const cachedReplays = useQuery({
    queryKey: sandboxQueryKeys.replays('all', true, 100, 0),
    queryFn: () => fetchSandboxReplays({ includeArchived: true, limit: 100, offset: 0 }),
    enabled: false,
    staleTime: 30_000,
  });

  const tokens = useQuery({
    queryKey: ['watchlist', 'total-count'],
    queryFn: fetchWatchlistTotalCount,
    enabled: !owns.tokens,
    staleTime: 60_000,
    retry: false,
  });
  const orders = useQuery({
    queryKey: ['orders', 'active-count'],
    queryFn: fetchActiveOrdersCount,
    enabled: !owns.orders && cachedOrders.data === undefined,
    staleTime: 30_000,
    retry: false,
  });
  const journal = useQuery({
    queryKey: ['transactions', 'total-count'],
    queryFn: fetchJournalOperationsCount,
    enabled: !owns.journal && cachedJournal.data === undefined,
    staleTime: 30_000,
    retry: false,
  });
  const robots = useQuery({
    queryKey: ['trading-bots'],
    queryFn: () => fetchTradingBots(false),
    select: (data) => data.data.length,
    enabled: !owns.robots,
    staleTime: 60_000,
    retry: false,
  });
  const sandbox = useQuery({
    queryKey: sandboxQueryKeys.replays('all', true, 1, 0),
    queryFn: () => fetchSandboxReplays({ includeArchived: true, limit: 1, offset: 0 }),
    select: (data) => data.total,
    enabled: !owns.sandbox && cachedReplays.data === undefined,
    staleTime: 60_000,
    retry: false,
  });

  const counts: SignalTradingCounts = {};
  if (owns.tokens) {
    if (overrides?.tokens !== undefined) counts.tokens = overrides.tokens;
  } else if (tokens.data !== undefined) counts.tokens = tokens.data;

  if (owns.orders) {
    if (overrides?.orders !== undefined) counts.orders = overrides.orders;
  } else if (cachedOrders.data !== undefined) {
    counts.orders = cachedOrders.data.filter((group) => group.status !== 'closed').length;
  } else if (orders.data !== undefined) counts.orders = orders.data;

  if (owns.journal) {
    if (overrides?.journal !== undefined) counts.journal = overrides.journal;
  } else if (cachedJournal.data !== undefined) counts.journal = cachedJournal.data.length;
  else if (journal.data !== undefined) counts.journal = journal.data;

  if (owns.robots) {
    if (overrides?.robots !== undefined) counts.robots = overrides.robots;
  } else if (robots.data !== undefined) counts.robots = robots.data;

  if (owns.sandbox) {
    if (overrides?.sandbox !== undefined) counts.sandbox = overrides.sandbox;
  } else if (cachedReplays.data !== undefined) counts.sandbox = cachedReplays.data.total;
  else if (sandbox.data !== undefined) counts.sandbox = sandbox.data;

  return counts;
}
