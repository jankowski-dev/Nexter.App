import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchTradingBots, fetchWatchlistGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type {
  Asset,
  PortfolioTokenSummary,
  Position,
  TradeGroupSummary,
  WatchlistEntry,
} from '@nexter/contracts';
import { SignalOverviewPage } from './signal-overview-page';
import { fetchSignalMarketToday, signalMarketTodayQueryKey } from './signal-market';

function useBotsOverview() {
  const bots = useQuery({
    queryKey: ['trading-bots'],
    queryFn: () => fetchTradingBots(false),
    staleTime: 60_000,
  });
  return bots.data?.data ?? [];
}

export function TradingOverviewCommand({
  summaries,
  hiddenSummaries,
  summariesPending,
  summariesError,
  onRetrySummaries,
  positions,
  cashUsd,
  depositsUsd,
  closedPnlTodayUsd,
  priceUpdatedAt = null,
  defaultGroupId,
  onBuyTarget,
  onOpenMarketToken,
  onSellOrders,
  onOpenOrder,
}: {
  summaries: PortfolioTokenSummary[];
  hiddenSummaries: PortfolioTokenSummary[];
  summariesPending: boolean;
  summariesError: unknown | null;
  onRetrySummaries: () => void;
  positions: Position[];
  cashUsd: string;
  depositsUsd: string;
  closedPnlTodayUsd: string;
  priceUpdatedAt?: string | null;
  defaultGroupId: string | null;
  onBuyTarget: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
}) {
  const bots = useBotsOverview();
  const signalGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });
  const signalDefaultGroupId =
    signalGroups.data?.groups.find((group) => group.isDefault)?.id ?? defaultGroupId;
  const signalMarket = useQuery({
    queryKey: signalMarketTodayQueryKey(signalDefaultGroupId),
    queryFn: () => fetchSignalMarketToday(signalDefaultGroupId),
    enabled: !signalGroups.isPending,
    staleTime: 60_000,
  });
  const marketEntries = useMemo(() => signalMarket.data?.data ?? [], [signalMarket.data]);

  if (summariesPending) {
    return <LoadingRows rows={10} />;
  }
  if (summariesError) {
    return (
      <ErrorState
        message={toRussianError(summariesError, 'Не удалось загрузить сводку')}
        onRetry={onRetrySummaries}
      />
    );
  }

  const marketLoading = signalGroups.isPending || signalMarket.isPending;

  return (
    <SignalOverviewPage
      summaries={summaries}
      hiddenSummaries={hiddenSummaries}
      positions={positions}
      cashUsd={cashUsd}
      depositsUsd={depositsUsd}
      closedPnlTodayUsd={closedPnlTodayUsd}
      priceUpdatedAt={priceUpdatedAt}
      bots={bots}
      marketEntries={marketEntries}
      marketLoading={marketLoading}
      marketError={signalGroups.isError || signalMarket.isError}
      onBuyTarget={onBuyTarget}
      onOpenMarketToken={onOpenMarketToken}
      onSellOrders={onSellOrders}
      onOpenOrder={onOpenOrder}
    />
  );
}
