import { NotFoundException } from '@nestjs/common';
import type { WatchlistChartResponse } from '@nexter/contracts';
import { assets, chains, watchlist, type Database } from '@nexter/db';
import { and, eq } from 'drizzle-orm';
import type { PricingService } from '../accounting/pricing.service';
import type { MarketDataService } from '../market-data/market-data.service';
import { EMPTY_CHART_METRICS, chartMetricsFromHistory, type ChartMetrics } from './chart-metrics';
import type { WatchlistEntryRow } from './watchlist.shared';

export async function chart(
  db: Database,
  marketData: MarketDataService,
  pricing: PricingService,
  userId: string,
  id: string,
  days: number,
): Promise<WatchlistChartResponse> {
  const [row] = await db
    .select({
      assetId: assets.id,
      bscContractAddress: watchlist.bscContractAddress,
      ethereumContractAddress: watchlist.ethereumContractAddress,
      contractAddress: assets.contractAddress,
      coingeckoId: assets.coingeckoId,
      chainCode: chains.code,
    })
    .from(watchlist)
    .innerJoin(assets, eq(watchlist.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
    .limit(1);

  if (!row) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
  }

  const chainAddress =
    row.chainCode === 'bsc'
      ? row.bscContractAddress
      : row.chainCode === 'ethereum'
        ? row.ethereumContractAddress
        : null;

  if (days === 1 || days === 7) {
    const intraday = await marketData.getIntradayHistory(
      row.chainCode,
      chainAddress ?? row.contractAddress,
      row.coingeckoId,
      days * 24,
    );
    if (intraday.points.length >= 2) {
      return { days, source: intraday.source, granularity: 'hour', points: intraday.points };
    }
  }

  const history = await marketData.getPriceHistory(
    row.chainCode,
    chainAddress ?? row.contractAddress,
    row.coingeckoId,
    days,
  );

  if (history.points.length >= 2) {
    return { days, source: history.source, granularity: 'day', points: history.points };
  }

  const cutoff = Date.now() - days * 86_400_000;
  const manualPoints = (await pricing.list(row.assetId))
    .filter((price) => new Date(price.observedAt).getTime() >= cutoff)
    .map((price) => ({
      date: price.observedAt.slice(0, 10),
      priceUsd: price.priceUsd,
    }))
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-days);

  if (manualPoints.length >= 2) {
    return { days, source: 'manual', granularity: 'day', points: manualPoints };
  }

  return { days, source: history.source, granularity: 'day', points: history.points };
}

export async function chartMetrics(
  marketData: MarketDataService,
  row: WatchlistEntryRow,
): Promise<ChartMetrics> {
  const chainAddress =
    row.chainCode === 'bsc'
      ? row.entry.bscContractAddress
      : row.chainCode === 'ethereum'
        ? row.entry.ethereumContractAddress
        : null;
  const history = await marketData
    .getCachedPriceHistory(
      row.chainCode,
      chainAddress ?? row.asset.contractAddress,
      row.asset.coingeckoId,
    )
    .catch(() => null);
  if (!history || history.points.length < 2) return EMPTY_CHART_METRICS;

  return chartMetricsFromHistory(history.points);
}
