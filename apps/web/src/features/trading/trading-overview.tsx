import { Card, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchPortfolioTokenSummaries, fetchPositions } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import type { TradeGroupSummary } from '@nexter/contracts';
import { PortfolioTokenRow } from '../portfolio/portfolio-token-row';
import { useRuntimeSettings } from '../settings/use-settings';
import { SwapRecoveryPanel } from '../trade/swap-recovery-panel';
import { SwapFailurePanel } from '../trade/swap-failure-panel';
import { SwapReviewPanel } from '../trade/swap-review-panel';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { useWatchlistLogos } from '../watchlist/use-watchlist-logos';

export function TradingOverview() {
  const navigate = useNavigate();
  const runtime = useRuntimeSettings();
  const portfolioPoll = runtime.portfolioPollSeconds * 1000;
  const [buyToken, setBuyToken] = useState<string | null>(null);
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
  const activeTokenRows = (tokenSummaries.data?.data ?? []).filter(
    (item) => item.openOrdersCount > 0,
  );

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
  const buyAsset = buyToken
    ? (data.positions.find((position) => position.asset.id === buyToken)?.asset ?? null)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm">
        <span className="text-zinc-500">
          Капитал{' '}
          <span className="font-mono font-semibold tabular-nums text-zinc-900">
            {formatUsd(data.equityUsd)}
          </span>
        </span>
        <span className="text-zinc-500">
          Свободно{' '}
          <span className="font-mono font-semibold tabular-nums text-zinc-900">
            {formatUsd(data.cashUsd)}
          </span>
        </span>
      </div>

      <SwapReviewPanel />
      <SwapRecoveryPanel />
      <SwapFailurePanel />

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
                  onBuy={(asset) => setBuyToken(asset.id)}
                  onOpenOrder={(group) => openTradeGroup(group)}
                  onSellOrders={(groups) => setSellGroups(groups)}
                />
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {buyAsset ? (
        <TokenTradeDrawer
          token={buyAsset}
          initialMode="buy"
          marketPriceUsd={positionByAsset.get(buyAsset.id)?.priceUsd ?? null}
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
