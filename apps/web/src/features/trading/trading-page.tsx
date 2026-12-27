import { useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { fetchAccounts, fetchWatchlist, fetchWatchlistGroups } from '@/lib/api';
import { SignalJournalPage } from '../journal/signal-journal-page';
import { SignalCryptoStatisticsPage } from '../statistics/signal-crypto-statistics-page';
import { SignalOrdersPage } from '../orders/signal-orders-page';
import { fetchAllOrders } from '@/lib/orders-query';
import { SandboxV2Page } from '../sandbox/sandbox-v2-page';
import { TestingPage } from '../testing/testing-page';
import { WatchlistPage } from '../watchlist/watchlist-page';
import { TradingOverview } from './trading-overview';
import type { TradingTab } from './trading-tabs';

async function prefetchTokensData(queryClient: QueryClient) {
  try {
    const groups = await queryClient.ensureQueryData({
      queryKey: ['watchlist-groups'],
      queryFn: fetchWatchlistGroups,
      staleTime: 60_000,
    });
    const groupId = groups.groups.find((group) => group.isDefault)?.id ?? null;
    await queryClient.prefetchInfiniteQuery({
      queryKey: ['watchlist', groupId],
      queryFn: ({ pageParam }) =>
        fetchWatchlist(false, pageParam ?? undefined, groupId ?? undefined),
      initialPageParam: null as string | null,
      staleTime: 30_000,
    });
  } catch {
    // Prefetch is best-effort; the page handles its own errors on mount.
  }
}

function prefetchOrdersData(queryClient: QueryClient) {
  void queryClient.prefetchQuery({
    queryKey: ['orders', 'all'],
    queryFn: fetchAllOrders,
    staleTime: 30_000,
  });
  void queryClient.prefetchQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
}

let secondaryPrefetchScheduled = false;

function scheduleTradingDataPrefetch(queryClient: QueryClient) {
  if (secondaryPrefetchScheduled) return;
  secondaryPrefetchScheduled = true;
  const run = () => {
    void prefetchTokensData(queryClient);
    prefetchOrdersData(queryClient);
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 2500 });
  } else {
    window.setTimeout(run, 1200);
  }
}

export function TradingPage({ tab }: { tab: TradingTab }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    scheduleTradingDataPrefetch(queryClient);
  }, [queryClient]);

  if (tab === 'tokens') {
    return <WatchlistPage />;
  }
  if (tab === 'orders') {
    return <SignalOrdersPage />;
  }
  if (tab === 'journal') {
    return <SignalJournalPage />;
  }
  if (tab === 'robots') {
    return <TestingPage />;
  }
  if (tab === 'sandbox') {
    return <SandboxV2Page />;
  }
  if (tab === 'statistics') {
    return <SignalCryptoStatisticsPage />;
  }
  return <TradingOverview />;
}
