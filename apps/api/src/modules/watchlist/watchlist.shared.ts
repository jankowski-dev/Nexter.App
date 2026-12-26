import type { WatchlistEntry } from '@nexter/contracts';
import { assets, watchlist } from '@nexter/db';
import { sql } from 'drizzle-orm';
import { decimal } from '../../shared/money/decimal';
import type { PriceQuote } from '../accounting/pricing.service';
import { EMPTY_CHART_METRICS, type ChartMetrics } from './chart-metrics';

export interface WatchlistMeta {
  ip?: string;
  userAgent?: string;
}

export function iconForAudit(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) return value;
  return value.startsWith('data:image/') ? `data:image;base64,${value.length} chars` : value;
}

export interface WatchlistEntryRow {
  entry: typeof watchlist.$inferSelect;
  asset: typeof assets.$inferSelect;
  chainCode: string;
}

/**
 * Cursors carry millisecond ISO dates; `timestamptz` stores microseconds.
 * Use the same truncated expression for ordering and the page predicate.
 */
export const createdAtMs = sql`date_trunc('milliseconds', ${watchlist.createdAt})`;

export function toContract(
  row: WatchlistEntryRow,
  quote: PriceQuote | undefined,
  groupIds: string[],
  chartMetrics: ChartMetrics = EMPTY_CHART_METRICS,
): WatchlistEntry {
  const latest = quote?.priceUsd ?? null;
  const change = quote?.change24hPct ?? null;
  const derivedPrevious =
    latest && change && decimal(change).gt(-100)
      ? decimal(latest)
          .div(decimal('1').plus(decimal(change).div(100)))
          .toFixed(8)
      : null;

  return {
    id: row.entry.id,
    asset: {
      id: row.asset.id,
      chainId: row.asset.chainId,
      chainCode: row.chainCode,
      symbol: row.asset.symbol,
      name: row.asset.name,
      decimals: row.asset.decimals,
      contractAddress: row.asset.contractAddress,
      coingeckoId: row.asset.coingeckoId,
      logoUrl: row.asset.logoUrl,
      isStablecoin: row.asset.isStablecoin,
      isCashEquivalent: row.asset.isCashEquivalent,
      isVerified: row.asset.isVerified,
    },
    groupId: row.entry.groupId,
    groupIds: groupIds.length > 0 ? groupIds : row.entry.groupId ? [row.entry.groupId] : [],
    logoUrl: row.asset.logoUrl,
    thesis: row.entry.thesis,
    tags: row.entry.tags,
    twitterUrl: row.entry.twitterUrl,
    websiteUrl: row.entry.websiteUrl,
    telegramUrl: row.entry.telegramUrl,
    discordUrl: row.entry.discordUrl,
    bscContractAddress: row.entry.bscContractAddress,
    ethereumContractAddress: row.entry.ethereumContractAddress,
    investors: row.entry.investors,
    priority: row.entry.priority,
    swapEnabled: row.entry.swapEnabled,
    archivedAt: row.entry.archivedAt?.toISOString() ?? null,
    createdAt: row.entry.createdAt.toISOString(),
    updatedAt: row.entry.updatedAt.toISOString(),
    priceUsd: latest,
    price24hAgoUsd: derivedPrevious,
    change24hPct: change,
    change7dPct: quote?.change7dPct ?? null,
    change30dPct: quote?.change30dPct ?? null,
    change90dPct: chartMetrics.change90dPct,
    change1yPct: quote?.change1yPct ?? null,
    marketCapUsd: quote?.marketCapUsd ?? null,
    sparkline: chartMetrics.sparkline,
    priceUpdatedAt: quote?.changedAt.toISOString() ?? null,
    priceFetchedAt: quote?.fetchedAt.toISOString() ?? null,
    priceSource: quote?.source ?? null,
  };
}
