import { Card, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import {
  fetchDashboardSummary,
  fetchPortfolioTokenSummaries,
  fetchPositions,
  fetchWatchlistGroups,
  updateWatchlist,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useUi2Scope } from '@/lib/ui-v2';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import type { Asset, TradeGroupSummary, WatchlistEntry } from '@nexter/contracts';
import { PortfolioTokenRow } from '../portfolio/portfolio-token-row';
import { useRuntimeSettings } from '../settings/use-settings';
import { SwapRecoveryPanel } from '../trade/swap-recovery-panel';
import { SwapReviewPanel } from '../trade/swap-review-panel';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { TokenDrawer } from '../watchlist/token-drawer';
import { useWatchlistLogos } from '../watchlist/use-watchlist-logos';
import { TradingOverviewCards } from './trading-overview-cards';
import { TradingOverviewCommand } from './trading-overview-command';

export function TradingOverview() {
  const navigate = useNavigate();
  const ui2 = useUi2Scope();
  const queryClient = useQueryClient();
  const runtime = useRuntimeSettings();
  const portfolioPoll = runtime.portfolioPollSeconds * 1000;
  const [buyTarget, setBuyTarget] = useState<{
    asset: Asset;
    marketPriceUsd: string | null;
  } | null>(null);
  const [marketToken, setMarketToken] = useState<WatchlistEntry | null>(null);
  const [sellGroups, setSellGroups] = useState<TradeGroupSummary[] | null>(null);
  const positions = useQuery({
    queryKey: ['positions'],
    queryFn: fetchPositions,
    refetchInterval: portfolioPoll,
  });
  const refetchPositions = useCallback(() => {
    void positions.refetch();
  }, [positions.refetch]);
  const watchlistLogos = useWatchlistLogos();
  const tokenSummaries = useQuery({
    queryKey: ['portfolio-token-summaries'],
    queryFn: fetchPortfolioTokenSummaries,
    refetchInterval: portfolioPoll,
  });
  const dashboard = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
    refetchInterval: portfolioPoll,
  });
  const watchlistGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });
  const defaultGroupId = watchlistGroups.data?.groups.find((group) => group.isDefault)?.id ?? null;
  const activeTokenRows = (tokenSummaries.data?.data ?? []).filter(
    (item) => item.openOrdersCount > 0,
  );
  const changeGroupsMutation = useMutation({
    mutationFn: ({ id, groupIds }: { id: string; groupIds: string[] }) =>
      updateWatchlist(id, { groupIds }),
    onSuccess: (updated) => {
      setMarketToken(updated);
      void queryClient.invalidateQueries({ queryKey: ['overview-market'] });
    },
  });
  const swapMutation = useMutation({
    mutationFn: ({ id, swapEnabled }: { id: string; swapEnabled: boolean }) =>
      updateWatchlist(id, { swapEnabled }),
    onSuccess: (updated) => {
      setMarketToken(updated);
      void queryClient.invalidateQueries({ queryKey: ['overview-market'] });
    },
  });

  function openTradeGroup(group: TradeGroupSummary): void {
    if (group.status === 'closed') {
      void navigate({ to: '/trading/trades/$tradeId', params: { tradeId: group.id } });
      return;
    }
    setSellGroups([group]);
  }

  if (positions.isPending) {
    return <LoadingRows rows={8} />;
  }

  if (positions.isError || !positions.data) {
    return (
      <ErrorState
        message={toRussianError(positions.error, 'Не удалось загрузить позиции')}
        onRetry={refetchPositions}
      />
    );
  }

  const data = positions.data;
  const positionByAsset = new Map(data.positions.map((position) => [position.asset.id, position]));
  const modals = (
    <>
      {buyTarget ? (
        <TokenTradeDrawer
          token={buyTarget.asset}
          initialMode="buy"
          marketPriceUsd={buyTarget.marketPriceUsd}
          onClose={() => setBuyTarget(null)}
          onCompleted={refetchPositions}
        />
      ) : null}

      {marketToken ? (
        <TokenDrawer
          entry={marketToken}
          groups={watchlistGroups.data?.groups ?? []}
          defaultGroupId={defaultGroupId}
          onGroupsChange={(entry, groupIds) =>
            changeGroupsMutation.mutate({ id: entry.id, groupIds })
          }
          groupBusy={changeGroupsMutation.isPending}
          onClose={() => setMarketToken(null)}
          onSwapChange={(entry, swapEnabled) => swapMutation.mutate({ id: entry.id, swapEnabled })}
          swapBusy={swapMutation.isPending}
          onBuy={(entry) => {
            setMarketToken(null);
            setBuyTarget({ asset: entry.asset, marketPriceUsd: entry.priceUsd });
          }}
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
    </>
  );

  if (ui2) {
    return (
      <div className="space-y-4">
        <SwapReviewPanel />
        <SwapRecoveryPanel />
        <TradingOverviewCommand
          summaries={tokenSummaries.data?.data ?? []}
          hiddenSummaries={tokenSummaries.data?.hidden ?? []}
          summariesPending={tokenSummaries.isPending}
          summariesError={tokenSummaries.isError ? tokenSummaries.error : null}
          onRetrySummaries={() => void tokenSummaries.refetch()}
          positions={data.positions}
          cashUsd={data.cashUsd}
          depositsUsd={dashboard.data?.depositsUsd ?? '0'}
          closedPnlTodayUsd={dashboard.data?.closedPnlTodayUsd ?? '0'}
          priceUpdatedAt={dashboard.data?.priceUpdatedAt ?? null}
          logoByAsset={watchlistLogos}
          defaultGroupId={defaultGroupId}
          onBuyTarget={(asset, marketPriceUsd) => setBuyTarget({ asset, marketPriceUsd })}
          onOpenMarketToken={setMarketToken}
          onSellOrders={setSellGroups}
          onOpenOrder={openTradeGroup}
        />
        {modals}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <TradingOverviewCards
        summaries={tokenSummaries.data?.data ?? []}
        cashUsd={data.cashUsd}
        depositsUsd={dashboard.data?.depositsUsd ?? '0'}
        closedPnlTodayUsd={dashboard.data?.closedPnlTodayUsd ?? '0'}
        onOpenMarketToken={setMarketToken}
      />

      <SwapReviewPanel />
      <SwapRecoveryPanel />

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
                  onBuy={(asset) =>
                    setBuyTarget({
                      asset,
                      marketPriceUsd: positionByAsset.get(asset.id)?.priceUsd ?? null,
                    })
                  }
                  onOpenOrder={(group) => openTradeGroup(group)}
                  onSellOrders={(groups) => setSellGroups(groups)}
                />
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {modals}
    </div>
  );
}
