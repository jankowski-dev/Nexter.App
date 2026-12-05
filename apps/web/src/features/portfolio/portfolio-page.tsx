import { Card, CardTitle } from '@/components/ui/card';
import { NavIcon } from '@/components/nav-icon';
import { StatCard } from '@/components/ui/stat-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import {
  fetchDashboardSummary,
  fetchPortfolioTokenSummaries,
  fetchPositions,
  fetchReports,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatRatio, formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import type { Asset, TradeGroupSummary } from '@nexter/contracts';
import { TradesPanel } from '../trades/trades-panel';
import { SwapRecoveryPanel } from '../trade/swap-recovery-panel';
import { SwapReviewPanel } from '../trade/swap-review-panel';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { useWatchlistLogos } from '../watchlist/use-watchlist-logos';
import { PortfolioEquityCard } from './portfolio-equity-chart';
import { PortfolioTokenRow } from './portfolio-token-row';
import { useRuntimeSettings } from '../settings/use-settings';
import { TestingPage } from '../testing/testing-page';
import { SandboxPage } from '../sandbox/sandbox-page';
import { OperationsPage } from '../operations/operations-page';
import { WatchlistPage } from '../watchlist/watchlist-page';
import { ReportsPage } from '../reports/reports-page';
import { cryptoTabs, hashForTab, tabFromLocation, type CryptoTab } from './portfolio-tabs';

export function PortfolioPage() {
  const navigate = useNavigate();
  const runtime = useRuntimeSettings();
  const portfolioPoll = runtime.portfolioPollSeconds * 1000;
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [tab, setTab] = useState<CryptoTab>(() =>
    tabFromLocation(
      typeof window === 'undefined' ? '/portfolio' : window.location.pathname,
      typeof window === 'undefined' ? undefined : window.location.hash,
    ),
  );

  useEffect(() => {
    setTab(
      tabFromLocation(pathname, typeof window === 'undefined' ? undefined : window.location.hash),
    );
  }, [pathname]);

  const [buyToken, setBuyToken] = useState<Asset | null>(null);
  const [sellGroups, setSellGroups] = useState<TradeGroupSummary[] | null>(null);
  const positions = useQuery({
    queryKey: ['positions'],
    queryFn: fetchPositions,
    refetchInterval: portfolioPoll,
  });
  const refetchPositions = useCallback(() => {
    void positions.refetch();
  }, [positions.refetch]);

  function openTradeGroup(group: TradeGroupSummary): void {
    if (group.status === 'closed') {
      void navigate({ to: '/trades/$tradeId', params: { tradeId: group.id } });
      return;
    }
    setSellGroups([group]);
  }
  const watchlistLogos = useWatchlistLogos();
  const tokenSummaries = useQuery({
    queryKey: ['portfolio-token-summaries'],
    queryFn: fetchPortfolioTokenSummaries,
    enabled: tab === 'overview',
    refetchInterval: portfolioPoll,
  });
  const dashboardSummary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
    enabled: tab === 'overview',
    refetchInterval: portfolioPoll * 2,
  });
  const reports = useQuery({
    queryKey: ['reports', 'all-time'],
    queryFn: () => fetchReports(),
    enabled: tab === 'overview',
    refetchInterval: runtime.reportsPollSeconds * 1000,
    staleTime: 60_000,
  });
  const activeTokenRows = (tokenSummaries.data?.data ?? []).filter(
    (item) => item.openOrdersCount > 0,
  );

  if (tab === 'overview' && positions.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Обзор" />
        <LoadingRows rows={8} />
      </div>
    );
  }

  if (tab === 'overview' && (positions.isError || !positions.data)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Обзор" />
        <ErrorState
          message={toRussianError(positions.error, 'Не удалось загрузить позиции')}
          onRetry={refetchPositions}
        />
      </div>
    );
  }

  const data = positions.data;
  const activeTabLabel = cryptoTabs.find((item) => item.value === tab)?.label ?? 'Обзор';
  const positionByAsset = new Map(
    (data?.positions ?? []).map((position) => [position.asset.id, position]),
  );

  function changeTab(next: CryptoTab): void {
    setTab(next);
    setBuyToken(null);
    setSellGroups(null);
    window.history.replaceState(null, '', `/portfolio${hashForTab(next)}`);
  }

  return (
    <div className="space-y-6">
      <PageHeader title={activeTabLabel} />

      <SegmentedControl
        value={tab}
        onChange={changeTab}
        ariaLabel="Раздел крипты"
        role="tablist"
        options={cryptoTabs.map(({ value, label, icon }) => ({
          value,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <NavIcon name={icon} className="h-4 w-4" />
              {label}
            </span>
          ),
        }))}
      />

      {tab === 'overview' && data ? (
        <>
          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <PortfolioEquityCard
              current={{
                date: new Date().toISOString(),
                cashUsd: data.cashUsd,
                positionsValueUsd: data.positionsValueUsd,
                equityUsd: data.equityUsd,
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
              <StatCard
                title="Стоимость позиций"
                value={formatUsd(data.positionsValueUsd)}
                description="По последним ценам"
                icon="portfolio"
                tone="emerald"
                size="dense"
              />
              <StatCard
                title="Капитал"
                value={formatUsd(data.equityUsd)}
                description="Позиции + свободный капитал"
                icon="statistics"
                tone="sky"
                size="dense"
              />
              <StatCard
                title="Профит-фактор"
                value={formatRatio(reports.data?.summary.profitFactor)}
                description="Валовая прибыль / валовый убыток"
                icon="statistics"
                tone="amber"
                size="dense"
              />
              <StatCard
                title="Мои инвестиции"
                value={
                  dashboardSummary.data ? formatUsd(dashboardSummary.data.netDepositsUsd) : '—'
                }
                description="Пополнения минус выводы"
                icon="operations"
                tone="violet"
                size="dense"
              />
            </div>
          </div>

          {tokenSummaries.isPending ? <LoadingRows rows={4} /> : null}
          {tokenSummaries.isError ? (
            <ErrorState
              message={toRussianError(tokenSummaries.error, 'Не удалось загрузить сводку')}
              onRetry={() => void tokenSummaries.refetch()}
            />
          ) : null}
          {!tokenSummaries.isPending && !tokenSummaries.isError ? (
            <Card>
              <CardTitle>Портфель по токенам</CardTitle>
              {activeTokenRows.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-600">Открытых ордеров нет.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {activeTokenRows.map((item) => (
                    <PortfolioTokenRow
                      key={item.asset.id}
                      item={item}
                      logoFallback={watchlistLogos.get(item.asset.id) ?? null}
                      marketPriceUsd={positionByAsset.get(item.asset.id)?.priceUsd ?? item.priceUsd}
                      onBuy={setBuyToken}
                      onOpenOrder={(group) => setSellGroups([group])}
                      onSellOrders={(groups) => setSellGroups(groups)}
                    />
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'tokens' ? <WatchlistPage embedded /> : null}
      {tab === 'sandbox' ? <SandboxPage embedded /> : null}
      {tab === 'orders' ? (
        <>
          <SwapReviewPanel />
          <SwapRecoveryPanel />
          <TradesPanel mode="journal" onOpenGroup={openTradeGroup} logos={watchlistLogos} />
        </>
      ) : null}
      {tab === 'operations' ? <OperationsPage embedded /> : null}
      {tab === 'robots' ? <TestingPage /> : null}
      {tab === 'statistics' ? <ReportsPage embedded /> : null}

      {buyToken ? (
        <TokenTradeDrawer
          token={buyToken}
          initialMode="buy"
          marketPriceUsd={positionByAsset.get(buyToken.id)?.priceUsd ?? null}
          onClose={() => setBuyToken(null)}
          onCompleted={refetchPositions}
        />
      ) : null}

      {sellGroups && sellGroups.length > 0 ? (
        <TokenTradeDrawer
          token={sellGroups[0].asset}
          initialMode="sell"
          tradeGroupIds={sellGroups.map((group) => group.id)}
          marketPriceUsd={positionByAsset.get(sellGroups[0].asset.id)?.priceUsd ?? null}
          onClose={() => setSellGroups(null)}
          onCompleted={refetchPositions}
        />
      ) : null}
    </div>
  );
}
