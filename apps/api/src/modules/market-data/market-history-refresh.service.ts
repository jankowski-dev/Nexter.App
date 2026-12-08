import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { eq, isNull } from 'drizzle-orm';
import { assets, chains, watchlist, type Database } from '@nexter/db';
import { env } from '../../shared/config/env';
import { DB } from '../../shared/db/db.module';
import { MarketDataService } from './market-data.service';

const MAX_AGE_MS = 6 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const INITIAL_DELAY_MS = 10_000;
const CHART_DAYS = 90;

@Injectable()
export class MarketHistoryRefreshService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MarketHistoryRefreshService.name);
  private timer: NodeJS.Timeout | null = null;
  private initialTimer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly marketData: MarketDataService,
  ) {}

  onApplicationBootstrap(): void {
    if (!env.MARKET_QUOTES_ENABLED || env.NODE_ENV === 'test') return;

    this.initialTimer = setTimeout(() => {
      void this.refresh();
    }, INITIAL_DELAY_MS);
    this.initialTimer.unref();

    this.timer = setInterval(() => {
      void this.refresh();
    }, CHECK_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.initialTimer) clearTimeout(this.initialTimer);
    this.timer = null;
    this.initialTimer = null;
  }

  private async refresh(): Promise<void> {
    if (this.running) return;
    this.running = true;

    try {
      const rows = await this.db
        .select({
          bscContractAddress: watchlist.bscContractAddress,
          ethereumContractAddress: watchlist.ethereumContractAddress,
          contractAddress: assets.contractAddress,
          coingeckoId: assets.coingeckoId,
          chainCode: chains.code,
        })
        .from(watchlist)
        .innerJoin(assets, eq(watchlist.assetId, assets.id))
        .innerJoin(chains, eq(assets.chainId, chains.id))
        .where(isNull(watchlist.archivedAt));

      let refreshed = 0;
      for (const row of rows) {
        const chainAddress =
          row.chainCode === 'bsc'
            ? row.bscContractAddress
            : row.chainCode === 'ethereum'
              ? row.ethereumContractAddress
              : null;

        try {
          await this.marketData.getPriceHistory(
            row.chainCode,
            chainAddress ?? row.contractAddress,
            row.coingeckoId,
            CHART_DAYS,
            { maxAgeMs: MAX_AGE_MS },
          );
          refreshed += 1;
        } catch (error) {
          this.logger.warn(
            `Watchlist history refresh failed for ${row.chainCode}:${
              chainAddress ?? row.contractAddress ?? row.coingeckoId ?? 'unknown'
            }: ${error instanceof Error ? error.message : 'unknown error'}`,
          );
        }
      }

      this.logger.log(`Watchlist chart history refreshed for ${refreshed}/${rows.length} tokens`);
    } catch (error) {
      this.logger.warn(
        `Watchlist chart history refresh failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    } finally {
      this.running = false;
    }
  }
}
