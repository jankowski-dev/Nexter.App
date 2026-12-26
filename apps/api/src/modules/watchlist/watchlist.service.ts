import { Inject, Injectable } from '@nestjs/common';
import type {
  WatchlistChartResponse,
  WatchlistCreateRequest,
  WatchlistEntry,
  WatchlistFromContractRequest,
  WatchlistGroup,
  WatchlistGroupCreateRequest,
  WatchlistGroupUpdateRequest,
  WatchlistGroupsResponse,
  WatchlistListQuery,
  WatchlistResponse,
  WatchlistTokenSearchQuery,
  WatchlistTokenSearchResult,
  WatchlistUpdateRequest,
} from '@nexter/contracts';
import type { Database } from '@nexter/db';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { PricingService } from '../accounting/pricing.service';
import { MarketDataService } from '../market-data/market-data.service';
import { SwapTokenRegistryService } from '../swap/swap-token-registry.service';
import * as chartModule from './watchlist.chart';
import * as discovery from './watchlist.discovery';
import * as entries from './watchlist.entries';
import * as groups from './watchlist.groups';
import * as icon from './watchlist.icon';
import type { WatchlistMeta } from './watchlist.shared';

@Injectable()
export class WatchlistService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly marketData: MarketDataService,
    private readonly pricing: PricingService,
    private readonly swapTokens: SwapTokenRegistryService,
  ) {}

  async chart(userId: string, id: string, days: number): Promise<WatchlistChartResponse> {
    return chartModule.chart(this.db, this.marketData, this.pricing, userId, id, days);
  }

  async listGroups(userId: string): Promise<WatchlistGroupsResponse> {
    return groups.listGroups(this.db, this.audit, userId);
  }

  async createGroup(
    userId: string,
    input: WatchlistGroupCreateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistGroup> {
    return groups.createGroup(this.db, this.audit, userId, input, meta);
  }

  async updateGroup(
    userId: string,
    id: string,
    input: WatchlistGroupUpdateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistGroup> {
    return groups.updateGroup(this.db, this.audit, userId, id, input, meta);
  }

  async deleteGroup(userId: string, id: string, meta: WatchlistMeta): Promise<void> {
    return groups.deleteGroup(this.db, this.audit, this.swapTokens, userId, id, meta);
  }

  async searchToken(
    userId: string,
    query: WatchlistTokenSearchQuery,
  ): Promise<WatchlistTokenSearchResult> {
    return discovery.searchToken(this.marketData, userId, query);
  }

  async fetchIcon(url: string): Promise<{ body: Buffer; contentType: string }> {
    return icon.fetchIcon(this.marketData, url);
  }

  async fromContract(
    userId: string,
    input: WatchlistFromContractRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistEntry> {
    return discovery.fromContract(
      this.db,
      this.audit,
      this.marketData,
      this.pricing,
      userId,
      input,
      meta,
    );
  }

  async list(userId: string, query: WatchlistListQuery): Promise<WatchlistResponse> {
    return entries.list(this.db, this.audit, this.marketData, this.pricing, userId, query);
  }

  async create(
    userId: string,
    input: WatchlistCreateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistEntry> {
    return entries.create(this.db, this.audit, this.marketData, this.pricing, userId, input, meta);
  }

  async update(
    userId: string,
    id: string,
    input: WatchlistUpdateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistEntry> {
    return entries.update(
      this.db,
      this.audit,
      this.marketData,
      this.pricing,
      this.swapTokens,
      userId,
      id,
      input,
      meta,
    );
  }

  async archive(userId: string, id: string, meta: WatchlistMeta): Promise<void> {
    return entries.archive(this.db, this.audit, userId, id, meta);
  }
}
