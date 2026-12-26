import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '@nexter/db';
import type {
  BotAggregateStats,
  BotCreateRequest,
  BotDetailResponse,
  BotEquityResponse,
  BotEventsResponse,
  BotSignalsResponse,
  BotStatsPeriod,
  BotStrategiesResponse,
  BotStrategyTemplate,
  BotTradeSummariesResponse,
  BotTradesResponse,
  BotUpdateRequest,
  TradingBotsResponse,
} from '@nexter/contracts';
import type { Pool } from 'pg';
import { AuditService } from '../../shared/audit/audit.service';
import { DB, DB_POOL } from '../../shared/db/db.module';
import { resolveTimezone } from '../accounting/report-period';
import { MarketQuoteService } from '../market-data/market-quote.service';
import { TradingNotificationsService } from '../notifications/trading-notifications.service';
import { TokenSettingsService } from '../settings/token-settings.service';
import { createBot, updateBot } from './trading-bots.bots-write';
import { closePositions } from './trading-bots.positions';
import type { BotMeta } from './trading-bots.shared';
import { aggregateStats } from './trading-bots.stats';
import {
  deleteBot,
  getBot,
  listBots,
  resetBot,
  startBot,
  stopBot,
  templates,
} from './trading-bots.bots';
import { equity, events, signals } from './trading-bots.telemetry';
import { tradeSummaries, trades } from './trading-bots.trades';

@Injectable()
export class TradingBotsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DB_POOL) private readonly pool: Pool,
    private readonly audit: AuditService,
    private readonly quotes: MarketQuoteService,
    private readonly tradingNotifications: TradingNotificationsService,
    private readonly tokenSettings: TokenSettingsService,
  ) {}

  templates(): BotStrategyTemplate[] {
    return templates();
  }

  async listStrategies(): Promise<BotStrategiesResponse> {
    return { data: this.templates() };
  }

  async listBots(
    userId: string,
    includeArchived = false,
    period?: BotStatsPeriod,
  ): Promise<TradingBotsResponse> {
    return listBots(this.db, this.quotes, userId, includeArchived, period, resolveTimezone);
  }

  async aggregateStats(userId: string, period: BotStatsPeriod): Promise<BotAggregateStats> {
    return aggregateStats(this.db, userId, period, resolveTimezone);
  }

  async getBot(userId: string, id: string): Promise<BotDetailResponse> {
    return getBot(this.db, this.quotes, userId, id);
  }

  async createBot(
    userId: string,
    input: BotCreateRequest,
    meta: BotMeta,
  ): Promise<BotDetailResponse> {
    return createBot(this.db, this.audit, this.quotes, this.tokenSettings, userId, input, meta);
  }

  async updateBot(
    userId: string,
    id: string,
    input: BotUpdateRequest,
    meta: BotMeta,
  ): Promise<BotDetailResponse> {
    return updateBot(this.db, this.audit, this.quotes, this.tokenSettings, userId, id, input, meta);
  }

  async startBot(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return startBot(this.db, this.audit, this.quotes, userId, id, meta);
  }

  async stopBot(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return stopBot(
      this.db,
      this.pool,
      this.audit,
      this.quotes,
      this.tradingNotifications,
      userId,
      id,
      meta,
    );
  }

  async resetBot(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return resetBot(this.db, this.pool, this.audit, this.quotes, userId, id, meta);
  }

  async closePositions(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return closePositions(
      this.db,
      this.pool,
      this.audit,
      this.quotes,
      this.tradingNotifications,
      userId,
      id,
      meta,
    );
  }

  async deleteBot(userId: string, id: string, meta: BotMeta): Promise<void> {
    return deleteBot(this.db, this.audit, userId, id, meta);
  }

  async trades(userId: string, id: string, limit: number, offset = 0): Promise<BotTradesResponse> {
    return trades(this.db, userId, id, limit, offset);
  }

  async tradeSummaries(userId: string, id: string): Promise<BotTradeSummariesResponse> {
    return tradeSummaries(this.db, userId, id);
  }

  async events(userId: string, id: string, limit: number, offset = 0): Promise<BotEventsResponse> {
    return events(this.db, userId, id, limit, offset);
  }

  async equity(
    userId: string,
    id: string,
    limit: number,
    offset = 0,
    days?: number,
  ): Promise<BotEquityResponse> {
    return equity(this.db, userId, id, limit, offset, days);
  }

  async signals(userId: string, id: string): Promise<BotSignalsResponse> {
    return signals(this.db, userId, id);
  }
}
