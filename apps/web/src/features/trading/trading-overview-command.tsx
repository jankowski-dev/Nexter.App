import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchTradeGroups, fetchTradingBot, fetchTradingBots, fetchWatchlist } from '@/lib/api';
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
  TradingCommandStrip,
} from './trading-overview-command-cards';
import {
  buildCommandBotsSummary,
  buildCommandPortfolioSummary,
  pickQuickTradeTargets,
} from './trading-overview-command-model';
import { CommandOperationsCard, CommandPositionsCard } from './trading-overview-command-positions';

function useBotsOverview() {
  const bots = useQuery({
    queryKey: ['trading-bots', 'today', 'overview'],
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
  summariesPending,
  summariesError,
  onRetrySummaries,
  positions,
  cashUsd,
  depositsUsd,
  closedPnlTodayUsd,
  logoByAsset,
  defaultGroupId,
  onBuyTarget,
  onOpenMarketToken,
  onSellOrders,
  onOpenOrder,
}: {
  summaries: PortfolioTokenSummary[];
  summariesPending: boolean;
  summariesError: unknown | null;
  onRetrySummaries: () => void;
  positions: Position[];
  cashUsd: string;
  depositsUsd: string;
  closedPnlTodayUsd: string;
  logoByAsset: ReadonlyMap<string, string | null>;
  defaultGroupId: string | null;
  onBuyTarget: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
}) {
  const botsOverview = useBotsOverview();
  const market = useQuery({
    queryKey: ['overview-market'],
    queryFn: () => fetchWatchlist(false),
    staleTime: 60_000,
  });
  const activeGroups = useQuery({
    queryKey: ['trade-groups', 'overview-active'],
    queryFn: () => fetchTradeGroups({ view: 'active', limit: 100 }),
    staleTime: 30_000,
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
  const targets = useMemo(
    () =>
      pickQuickTradeTargets({
        summaries,
        positions,
        activeGroups: activeGroups.data?.data ?? [],
        marketEntries,
        defaultGroupId,
      }),
    [summaries, positions, activeGroups.data, marketEntries, defaultGroupId],
  );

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

  const marketLoading = market.isPending;
  const closeQuickTarget = targets.close ? () => onSellOrders([targets.close!.group]) : null;
  const buyQuickTarget = targets.buy
    ? () => onBuyTarget(targets.buy!.asset, targets.buy!.marketPriceUsd)
    : null;

  return (
    <div className="toc-root">
      <TradingCommandStrip
        summary={summary}
        bots={botsOverview.loading || botsOverview.error ? null : botsOverview.summary}
        onBuy={buyQuickTarget}
        onClose={closeQuickTarget}
      />

      <div className="toc-summary-grid">
        <CommandTradingCard summary={summary} />
        <CommandBotsCard summary={botsOverview.summary} loading={botsOverview.loading} />
        <CommandMarketCard
          entries={marketEntries}
          defaultGroupId={defaultGroupId}
          isLoading={marketLoading}
          isError={market.isError}
          onRetry={() => void market.refetch()}
          onOpen={onOpenMarketToken}
          onBuy={(entry) => onBuyTarget(entry.asset, entry.priceUsd)}
        />
      </div>

      <CommandPositionsCard
        summaries={summaries}
        logoByAsset={logoByAsset}
        marketPriceByAsset={positionByAsset}
        onBuy={(asset, marketPriceUsd) => onBuyTarget(asset, marketPriceUsd)}
        onOpenOrder={onOpenOrder}
        onSellOrders={onSellOrders}
      />

      <CommandOperationsCard />
    </div>
  );
}
