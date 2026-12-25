import { Suspense, lazy, useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  fetchAccounts,
  fetchAssets,
  fetchCryptoStatistics,
  fetchWatchlist,
  fetchWatchlistGroups,
} from '@/lib/api';
import { NavIcon } from '@/components/nav-icon';
import { SectionTabs } from '@/components/section-tabs';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { LoadingRows } from '@/components/ui/states';
import { Tabs } from '@/components/ui/tabs';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { JournalPage, fetchAllJournalTransactions } from '../journal/journal-page';
import { SignalJournalPage } from '../journal/signal-journal-page';
import { SignalCryptoStatisticsPage } from '../statistics/signal-crypto-statistics-page';
import { OrdersPage, fetchAllClosedGroups } from '../orders/orders-page';
import { SignalOrdersPage } from '../orders/signal-orders-page';
import { SandboxPage } from '../sandbox/sandbox-page';
import { SandboxV2Page } from '../sandbox/sandbox-v2-page';
import { TestingPage } from '../testing/testing-page';
import { WatchlistPage } from '../watchlist/watchlist-page';
import { TradingOverview } from './trading-overview';
import { TradingSectionLayout } from './trading-section-layout';
import { tradingTabs, type TradingTab } from './trading-tabs';
import { useNavigate } from '@tanstack/react-router';

let statisticsPageImport: Promise<typeof import('../statistics/crypto-statistics-page')> | null =
  null;

let statisticsPreloadScheduled = false;

function preloadStatisticsPage() {
  statisticsPageImport ??= import('../statistics/crypto-statistics-page');
  return statisticsPageImport;
}

function scheduleStatisticsPreload() {
  if (statisticsPreloadScheduled) return;
  statisticsPreloadScheduled = true;
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => void preloadStatisticsPage(), { timeout: 2500 });
  } else {
    window.setTimeout(() => void preloadStatisticsPage(), 1500);
  }
}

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
    queryKey: ['orders', 'closed'],
    queryFn: fetchAllClosedGroups,
    staleTime: 30_000,
  });
  void queryClient.prefetchQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
}

function prefetchJournalData(queryClient: QueryClient) {
  void queryClient.prefetchQuery({
    queryKey: ['journal', 'swap'],
    queryFn: () => fetchAllJournalTransactions('swap'),
    staleTime: 30_000,
  });
  void queryClient.prefetchQuery({ queryKey: ['assets'], queryFn: fetchAssets });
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

const CryptoStatisticsPage = lazy(() =>
  preloadStatisticsPage().then((module) => ({
    default: module.CryptoStatisticsPage,
  })),
);

export function TradingPage({ tab }: { tab: TradingTab }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useEffect(() => {
    scheduleStatisticsPreload();
    scheduleTradingDataPrefetch(queryClient);
  }, [queryClient]);
  function prefetchStatisticsTab() {
    void preloadStatisticsPage();
    void queryClient.prefetchQuery({
      queryKey: ['crypto-statistics', 'all'],
      queryFn: () => fetchCryptoStatistics('all'),
      staleTime: 30_000,
    });
  }
  function prefetchTab(next: TradingTab) {
    if (next === 'statistics') {
      prefetchStatisticsTab();
      return;
    }
    if (next === 'orders') {
      prefetchOrdersData(queryClient);
      return;
    }
    if (next === 'journal') {
      prefetchJournalData(queryClient);
      return;
    }
    if (next === 'tokens') void prefetchTokensData(queryClient);
  }
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const routeByTab: Record<
    TradingTab,
    | '/trading'
    | '/trading/tokens'
    | '/trading/orders'
    | '/trading/journal'
    | '/trading/statistics'
    | '/trading/robots'
    | '/trading/sandbox'
  > = {
    overview: '/trading',
    tokens: '/trading/tokens',
    orders: '/trading/orders',
    journal: '/trading/journal',
    statistics: '/trading/statistics',
    robots: '/trading/robots',
    sandbox: '/trading/sandbox',
  };
  const tabOptions = tradingTabs.map((item) => ({
    value: item.value,
    label: ui2 ? (
      item.label
    ) : (
      <span className="inline-flex items-center gap-1.5">
        <NavIcon name={item.icon} className="h-4 w-4" />
        {item.label}
      </span>
    ),
    onIntent: () => prefetchTab(item.value),
  }));
  const sectionTabs = ui2 ? (
    <Tabs
      value={tab}
      options={tabOptions}
      onChange={(next) => void navigate({ to: routeByTab[next] })}
      ariaLabel="Разделы трейдинга"
    />
  ) : (
    <SegmentedControl
      value={tab}
      options={tabOptions}
      onChange={(next) => void navigate({ to: routeByTab[next] })}
      ariaLabel="Разделы трейдинга"
      role="tablist"
      variant={studio ? 'underline' : 'default'}
    />
  );

  if (signal) {
    if (tab === 'tokens') {
      return <WatchlistPage embedded sectionTabs={sectionTabs} />;
    }
    if (tab === 'orders') {
      return <SignalOrdersPage />;
    }
    if (tab === 'journal') {
      return <SignalJournalPage />;
    }
    if (tab === 'robots') {
      return <TestingPage sectionTabs={sectionTabs} />;
    }
    if (tab === 'sandbox') {
      return <SandboxV2Page sectionTabs={sectionTabs} />;
    }
    if (tab === 'statistics') {
      return <SignalCryptoStatisticsPage />;
    }
    return <TradingOverview />;
  }

  if (ui2) {
    if (tab === 'tokens') {
      return <WatchlistPage embedded sectionTabs={sectionTabs} />;
    }
    if (tab === 'orders') {
      return <OrdersPage embedded sectionTabs={sectionTabs} />;
    }
    if (tab === 'journal') {
      return <JournalPage embedded sectionTabs={sectionTabs} />;
    }
    if (tab === 'robots') {
      return <TestingPage sectionTabs={sectionTabs} />;
    }
    if (tab === 'sandbox') {
      return <SandboxV2Page sectionTabs={sectionTabs} />;
    }
    return (
      <TradingSectionLayout
        pageTitle={tab === 'statistics' ? 'Статистика' : 'Обзор'}
        sectionTabs={sectionTabs}
      >
        {tab === 'overview' ? <TradingOverview /> : null}
        {tab === 'statistics' ? (
          <Suspense fallback={<LoadingRows rows={8} />}>
            <CryptoStatisticsPage />
          </Suspense>
        ) : null}
      </TradingSectionLayout>
    );
  }

  if (tab === 'tokens') {
    return <WatchlistPage embedded sectionTabs={sectionTabs} />;
  }

  if (tab === 'orders') {
    return <OrdersPage embedded sectionTabs={sectionTabs} />;
  }

  if (tab === 'journal') {
    return <JournalPage embedded sectionTabs={sectionTabs} />;
  }

  if (tab === 'robots') {
    return <TestingPage sectionTabs={sectionTabs} />;
  }

  return (
    <div className="space-y-6">
      <SectionTabs
        title="Trading"
        ariaLabel="Разделы трейдинга"
        value={tab}
        tabs={tabOptions}
        onChange={(next) => void navigate({ to: routeByTab[next] })}
      />
      {tab === 'overview' ? <TradingOverview /> : null}
      {tab === 'statistics' ? (
        <Suspense fallback={<LoadingRows rows={8} />}>
          <CryptoStatisticsPage />
        </Suspense>
      ) : null}
      {tab === 'sandbox' ? <SandboxPage embedded /> : null}
    </div>
  );
}
