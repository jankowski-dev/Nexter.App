import { ErrorState, LoadingRows } from '@/components/ui/states';
import { useSignalDesign } from '@/lib/design';
import { fetchTradingBot, fetchTradingBots, fetchWatchlist, fetchWatchlistGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type {
  Asset,
  PortfolioTokenSummary,
  Position,
  TradeGroupSummary,
  WatchlistEntry,
} from '@nexter/contracts';
import {
  CommandBotsCard,
  CommandMarketCard,
  CommandTradingCard,
} from './trading-overview-command-cards';
import {
  buildCommandBotsSummary,
  buildCommandPortfolioSummary,
} from './trading-overview-command-model';
import { CommandPositionsCard } from './trading-overview-command-positions';
import { SignalOverviewPage } from './signal-overview-page';
import { fetchSignalMarketToday, signalMarketTodayQueryKey } from './signal-market';

function useBotsOverview() {
  const bots = useQuery({
    queryKey: ['trading-bots'],
    queryFn: () => fetchTradingBots(false),
    staleTime: 60_000,
  });
  const allBots = useMemo(() => bots.data?.data ?? [], [bots.data]);
  const botsWithPositions = useMemo(
    () => allBots.filter((bot) => bot.stats.openPositions > 0),
    [allBots],
  );
  const botDetails = useQueries({
    queries: botsWithPositions.map((bot) => ({
      queryKey: ['bot-overview', bot.id],
      queryFn: () => fetchTradingBot(bot.id),
      staleTime: 60_000,
    })),
  });
  const positions = useMemo(
    () => botDetails.flatMap((detail) => detail.data?.positions ?? []),
    [botDetails],
  );
  const summary = useMemo(() => buildCommandBotsSummary(allBots, positions), [allBots, positions]);
  const detailsLoading = botDetails.some((detail) => detail.isPending);

  return {
    summary,
    loading: bots.isPending || (botsWithPositions.length > 0 && detailsLoading),
    error: bots.isError,
    refetch: () => void bots.refetch(),
  };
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
  logoByAsset,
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
  logoByAsset: ReadonlyMap<string, string | null>;
  defaultGroupId: string | null;
  onBuyTarget: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
}) {
  const signal = useSignalDesign();
  const botsOverview = useBotsOverview();
  const market = useQuery({
    queryKey: ['overview-market'],
    queryFn: () => fetchWatchlist(false),
    staleTime: 60_000,
    enabled: !signal,
  });
  const signalGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
    enabled: signal,
  });
  const signalDefaultGroupId =
    signalGroups.data?.groups.find((group) => group.isDefault)?.id ?? defaultGroupId;
  const signalMarket = useQuery({
    queryKey: signalMarketTodayQueryKey(signalDefaultGroupId),
    queryFn: () => fetchSignalMarketToday(signalDefaultGroupId),
    enabled: signal && !signalGroups.isPending,
    staleTime: 60_000,
  });
  const summary = useMemo(
    () =>
      buildCommandPortfolioSummary({
        summaries,
        cashUsd,
        depositsUsd,
        closedPnlTodayUsd,
      }),
    [summaries, cashUsd, depositsUsd, closedPnlTodayUsd],
  );
  const positionByAsset = useMemo(
    () => new Map(positions.map((position) => [position.asset.id, position.priceUsd ?? null])),
    [positions],
  );
  const marketEntries = useMemo(() => market.data?.data ?? [], [market.data]);
  const signalMarketEntries = useMemo(() => signalMarket.data?.data ?? [], [signalMarket.data]);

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

  const marketLoading = signal
    ? signalGroups.isPending || signalMarket.isPending
    : market.isPending;

  if (signal) {
    return (
      <SignalOverviewPage
        summaries={summaries}
        hiddenSummaries={hiddenSummaries}
        positions={positions}
        cashUsd={cashUsd}
        depositsUsd={depositsUsd}
        closedPnlTodayUsd={closedPnlTodayUsd}
        priceUpdatedAt={priceUpdatedAt}
        bots={botsOverview.summary.bots}
        marketEntries={signalMarketEntries}
        marketLoading={marketLoading}
        marketError={signalGroups.isError || signalMarket.isError}
        onBuyTarget={onBuyTarget}
        onOpenMarketToken={onOpenMarketToken}
        onSellOrders={onSellOrders}
        onOpenOrder={onOpenOrder}
      />
    );
  }

  return (
    <div className="toc-root">
      <CommandMarketCard
        entries={marketEntries}
        defaultGroupId={defaultGroupId}
        isLoading={marketLoading}
        isError={market.isError}
        onRetry={() => void market.refetch()}
        onOpen={onOpenMarketToken}
        onBuy={(entry) => onBuyTarget(entry.asset, entry.priceUsd)}
      />

      <div className="toc-summary-grid">
        <CommandTradingCard summary={summary} />
        <CommandBotsCard summary={botsOverview.summary} loading={botsOverview.loading} />
      </div>

      <CommandPositionsCard
        summaries={summaries}
        hiddenSummaries={hiddenSummaries}
        logoByAsset={logoByAsset}
        marketPriceByAsset={positionByAsset}
        onBuy={(asset, marketPriceUsd) => onBuyTarget(asset, marketPriceUsd)}
        onOpenOrder={onOpenOrder}
        onSellOrders={onSellOrders}
      />
    </div>
  );
}
