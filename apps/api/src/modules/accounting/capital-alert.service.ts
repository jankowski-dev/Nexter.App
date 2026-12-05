import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { settings, type Database } from '@nexter/db';
import type { PositionsResponse } from '@nexter/contracts';
import type { Pool, PoolClient } from 'pg';
import { env } from '../../shared/config/env';
import { DB, DB_POOL } from '../../shared/db/db.module';
import { Decimal, decimal } from '../../shared/money/decimal';
import { ViberOutboxService } from '../notifications/viber-outbox.service';
import { SettingsService } from '../settings/settings.service';
import { ReportingService } from './reporting.service';

const CAPITAL_ALERT_LOCK_KEY = 'nexter:capital-alerts';
const THRESHOLD_PCT = 5;

interface CapitalAssetSnapshot {
  assetId: string;
  symbol: string;
  amount: string;
  priceUsd: string;
}

export interface CapitalAlertState {
  version: 2;
  day: string;
  dayStartAt: string;
  sampledAt: string;
  equityUsd: string;
  cashUsd: string;
  positions: CapitalAssetSnapshot[];
  missingPrices: string[];
  lastStep: number;
  lastAlertAt: string | null;
}

interface LeadingAsset {
  symbol: string;
  contributionUsd: string;
  changePct: string;
}

export interface CapitalAlertCopyInput {
  direction: 'up' | 'down';
  equityUsd: string;
  changeUsd: string;
  leading: LeadingAsset | null;
}

export interface CapitalAlertCopy {
  title: string;
  body: string;
}

function formatUsd(value: string): string {
  const amount = decimal(value);
  const absolute = amount.abs();
  return absolute.gte(10) ? absolute.toFixed(0) : absolute.toFixed(2);
}

export function capitalChangePct(baselineEquityUsd: string, currentEquityUsd: string) {
  const baseline = decimal(baselineEquityUsd);
  if (baseline.lte(0)) return null;
  return decimal(currentEquityUsd).minus(baseline).div(baseline).mul(100);
}

/** 5% is a daily step, not the change since the previous 5-minute sample. */
export function dailyStep(changePct: ReturnType<typeof decimal> | null): number {
  if (!changePct || changePct.abs().lt(THRESHOLD_PCT)) return 0;
  const steps = Math.floor(changePct.abs().div(THRESHOLD_PCT).toNumber());
  return changePct.gt(0) ? steps : -steps;
}

export function localDay(now: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function capitalAlertCopy(input: CapitalAlertCopyInput): CapitalAlertCopy {
  const change = decimal(input.changeUsd);
  const sign = change.gte(0) ? '+' : '-';
  const leading = input.leading
    ? ` ${input.leading.symbol} (${decimal(input.leading.changePct).gte(0) ? '+' : ''}${decimal(
        input.leading.changePct,
      ).toFixed(0)}%)`
    : '';
  return {
    title: input.direction === 'up' ? 'Увеличение капитала' : 'Уменьшение капитала',
    body: `${formatUsd(input.equityUsd)} USD (${sign}${formatUsd(input.changeUsd)} USD)${leading}`,
  };
}

function parseState(value: unknown): CapitalAlertState | null {
  if (!value || typeof value !== 'object') return null;
  const state = value as Partial<CapitalAlertState>;
  if (
    state.version !== 2 ||
    typeof state.day !== 'string' ||
    typeof state.dayStartAt !== 'string' ||
    typeof state.sampledAt !== 'string' ||
    typeof state.equityUsd !== 'string' ||
    typeof state.cashUsd !== 'string' ||
    typeof state.lastStep !== 'number' ||
    !Array.isArray(state.positions)
  ) {
    return null;
  }
  const positions: CapitalAssetSnapshot[] = [];
  for (const item of state.positions) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.assetId !== 'string' ||
      typeof item.symbol !== 'string' ||
      typeof item.amount !== 'string' ||
      typeof item.priceUsd !== 'string'
    ) {
      return null;
    }
    positions.push({
      assetId: item.assetId,
      symbol: item.symbol,
      amount: item.amount,
      priceUsd: item.priceUsd,
    });
  }
  return {
    version: 2,
    day: state.day,
    dayStartAt: state.dayStartAt,
    sampledAt: state.sampledAt,
    equityUsd: state.equityUsd,
    cashUsd: state.cashUsd,
    positions,
    missingPrices: Array.isArray(state.missingPrices)
      ? state.missingPrices.filter((item): item is string => typeof item === 'string')
      : [],
    lastStep: state.lastStep,
    lastAlertAt: typeof state.lastAlertAt === 'string' ? state.lastAlertAt : null,
  };
}

function snapshot(positions: PositionsResponse, now: Date, day: string): CapitalAlertState {
  return {
    version: 2,
    day,
    dayStartAt: now.toISOString(),
    sampledAt: now.toISOString(),
    equityUsd: positions.equityUsd,
    cashUsd: positions.cashUsd,
    positions: positions.positions
      .filter((position) => position.priceUsd !== null && decimal(position.amount).gt(0))
      .map((position) => ({
        assetId: position.asset.id,
        symbol: position.asset.symbol,
        amount: position.amount,
        priceUsd: position.priceUsd as string,
      })),
    missingPrices: positions.missingPrices,
    lastStep: 0,
    lastAlertAt: null,
  };
}

export function leadingAsset(
  previous: CapitalAssetSnapshot[],
  current: CapitalAssetSnapshot[],
  direction: 'up' | 'down',
): LeadingAsset | null {
  const previousById = new Map(previous.map((item) => [item.assetId, item]));
  let best:
    { symbol: string; contribution: ReturnType<typeof decimal>; changePct: string } | undefined;

  for (const item of current) {
    const before = previousById.get(item.assetId);
    if (!before) continue;
    const previousPrice = decimal(before.priceUsd);
    const currentPrice = decimal(item.priceUsd);
    if (previousPrice.lte(0) || currentPrice.lte(0)) continue;

    const held = Decimal.min(decimal(before.amount), decimal(item.amount));
    if (held.lte(0)) continue;
    const contribution = held.mul(currentPrice.minus(previousPrice));
    if (direction === 'up' ? contribution.lte(0) : contribution.gte(0)) continue;
    if (!best || contribution.abs().gt(best.contribution.abs())) {
      best = {
        symbol: item.symbol,
        contribution,
        changePct: currentPrice.div(previousPrice).minus(1).mul(100).toFixed(2),
      };
    }
  }

  if (!best) return null;
  return {
    symbol: best.symbol,
    contributionUsd: best.contribution.toFixed(8),
    changePct: best.changePct,
  };
}

@Injectable()
export class CapitalAlertService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CapitalAlertService.name);
  private timer: NodeJS.Timeout | null = null;
  private initialTimer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DB_POOL) private readonly pool: Pool,
    private readonly reporting: ReportingService,
    private readonly settings: SettingsService,
    private readonly outbox: ViberOutboxService,
  ) {}

  onApplicationBootstrap(): void {
    if (!env.VIBER_CAPITAL_ALERTS_ENABLED || env.NODE_ENV === 'test') return;

    this.initialTimer = setTimeout(() => {
      void this.tick();
    }, 10_000);
    this.initialTimer.unref();

    this.timer = setInterval(() => {
      void this.tick();
    }, 60_000);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.initialTimer) clearTimeout(this.initialTimer);
    this.timer = null;
    this.initialTimer = null;
  }

  /** One sampling pass; public for tests and manual dry-run checks. */
  async runOnce(now = new Date()): Promise<void> {
    const [row] = await this.db.select().from(settings).limit(1);
    if (!row) return;

    const runtime = await this.settings.getRuntime();
    const day = localDay(now, runtime.timezone);
    const previous = parseState(row.capitalAlertState);

    if (!runtime.viberNotificationsEnabled || !runtime.viberCapitalChangeEnabled) {
      // Keep a day-start anchor even while alerts are off, so enabling the
      // toggle in the middle of a day still measures the daily move.
      if (!previous || previous.day !== day) {
        const positions = await this.reporting.positions(row.userId);
        await this.saveState(row.userId, snapshot(positions, now, day));
      }
      return;
    }

    const positions = await this.reporting.positions(row.userId);
    const current = snapshot(positions, now, day);

    if (positions.missingPrices.length > 0) {
      if (previous && previous.day === day) {
        await this.saveState(row.userId, {
          ...previous,
          sampledAt: now.toISOString(),
          missingPrices: positions.missingPrices,
        });
      } else {
        await this.saveState(row.userId, current);
      }
      return;
    }

    if (!previous || previous.day !== day || previous.missingPrices.length > 0) {
      await this.saveState(row.userId, current);
      return;
    }

    const intervalMs = env.VIBER_CAPITAL_ALERTS_INTERVAL_SECONDS * 1000;
    const sampledAt = Date.parse(previous.sampledAt);
    if (!Number.isFinite(sampledAt)) {
      await this.saveState(row.userId, current);
      return;
    }
    const ageMs = now.getTime() - sampledAt;
    if (ageMs < intervalMs) return;
    if (ageMs > intervalMs * 2) {
      await this.saveState(row.userId, { ...previous, sampledAt: now.toISOString() });
      return;
    }

    const changePct = capitalChangePct(previous.equityUsd, current.equityUsd);
    const step = dailyStep(changePct);

    if (!changePct || step === 0) {
      await this.saveState(row.userId, {
        ...previous,
        sampledAt: now.toISOString(),
        missingPrices: [],
        lastStep: 0,
      });
      return;
    }

    const shouldAlert =
      Math.abs(step) > Math.abs(previous.lastStep) ||
      Math.sign(step) !== Math.sign(previous.lastStep);

    if (!shouldAlert) {
      await this.saveState(row.userId, {
        ...previous,
        sampledAt: now.toISOString(),
        missingPrices: [],
      });
      return;
    }

    const change = decimal(current.equityUsd).minus(decimal(previous.equityUsd));
    const direction = changePct.gt(0) ? 'up' : 'down';
    const leading = leadingAsset(previous.positions, current.positions, direction);
    const copy = capitalAlertCopy({
      direction,
      equityUsd: current.equityUsd,
      changeUsd: change.toFixed(8),
      leading,
    });

    if (env.VIBER_CAPITAL_ALERTS_DRY_RUN) {
      this.logger.log(`Capital alert dry run: ${copy.title}: ${copy.body}`);
    } else {
      await this.outbox.enqueue({
        userId: row.userId,
        type: 'capital_change',
        title: copy.title,
        body: copy.body,
        payload: {
          window: 'day',
          day,
          sampledAt: current.sampledAt,
          baselineAt: previous.dayStartAt,
          baselineEquityUsd: previous.equityUsd,
          equityUsd: current.equityUsd,
          changeUsd: change.toFixed(8),
          changePct: changePct.toFixed(2),
          step,
          direction,
          leadingAsset: leading,
          href: '/portfolio#overview',
        },
      });
    }

    await this.saveState(row.userId, {
      ...previous,
      sampledAt: now.toISOString(),
      missingPrices: [],
      lastStep: step,
      lastAlertAt: now.toISOString(),
    });
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    let client: PoolClient | null = null;
    let locked = false;

    try {
      client = await this.pool.connect();
      const result = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock(hashtext($1)::bigint) as locked',
        [CAPITAL_ALERT_LOCK_KEY],
      );
      locked = result.rows[0]?.locked === true;
      if (!locked) return;
      await this.runOnce();
    } catch (error) {
      this.logger.warn(
        `Capital alert tick failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      if (client) {
        if (locked) {
          await client
            .query('select pg_advisory_unlock(hashtext($1)::bigint)', [CAPITAL_ALERT_LOCK_KEY])
            .catch(() => undefined);
        }
        client.release();
      }
      this.running = false;
    }
  }

  private async saveState(userId: string, state: CapitalAlertState | Record<string, never>) {
    await this.db
      .update(settings)
      .set({ capitalAlertState: state as Record<string, unknown> })
      .where(eq(settings.userId, userId));
  }
}
