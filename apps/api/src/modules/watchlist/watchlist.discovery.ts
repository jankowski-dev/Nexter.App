import type {
  WatchlistEntry,
  WatchlistFromContractRequest,
  WatchlistTokenSearchQuery,
  WatchlistTokenSearchResult,
} from '@nexter/contracts';
import type { Database } from '@nexter/db';
import type { AuditService } from '../../shared/audit/audit.service';
import type { PricingService } from '../accounting/pricing.service';
import type { MarketDataService } from '../market-data/market-data.service';
import { create } from './watchlist.entries';
import type { WatchlistMeta } from './watchlist.shared';

export async function searchToken(
  marketData: MarketDataService,
  userId: string,
  query: WatchlistTokenSearchQuery,
): Promise<WatchlistTokenSearchResult> {
  return marketData.search(userId, query.chain, query.address);
}

export async function fromContract(
  db: Database,
  audit: AuditService,
  marketData: MarketDataService,
  pricing: PricingService,
  userId: string,
  input: WatchlistFromContractRequest,
  meta: WatchlistMeta,
): Promise<WatchlistEntry> {
  const { asset } = await marketData.ensureAsset(userId, input.chain, input.address);
  const membership =
    input.groupIds !== undefined
      ? { groupIds: input.groupIds }
      : input.groupId !== undefined
        ? { groupId: input.groupId }
        : {};

  return create(
    db,
    audit,
    marketData,
    pricing,
    userId,
    {
      assetId: asset.id,
      ...membership,
      thesis: input.thesis ?? null,
      tags: input.tags ?? [],
      twitterUrl: input.twitterUrl ?? null,
      websiteUrl: input.websiteUrl ?? null,
      investors: input.investors ?? [],
      priority: input.priority ?? 0,
    },
    meta,
  );
}
