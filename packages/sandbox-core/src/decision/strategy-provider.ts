import Decimal from 'decimal.js';
import type { Timestamp } from '../types';

/** One close-price sample passed to a single-strategy provider. */
export interface StrategyProviderSample {
  readonly priceUsd: string;
  readonly capturedAt: Timestamp;
}

/** OHLC context for strategies that need daily/4h candles. */
export interface StrategyProviderCandle {
  readonly openTime: Timestamp;
  readonly open: string;
  readonly high: string;
  readonly low: string;
  readonly close: string;
  readonly volumeUsd: string;
}

export interface StrategyProviderPosition {
  readonly amount: string;
  readonly avgCostUsd: string;
  readonly costBasisUsd: string;
}

/** Everything a code-defined strategy may read for one token bar. */
export interface StrategyProviderContext {
  readonly tokenId: string;
  readonly clockTime: Timestamp;
  readonly priceUsd: string;
  readonly change24hPct: string | null;
  readonly history: readonly StrategyProviderSample[];
  readonly candles: readonly StrategyProviderCandle[];
  readonly position: StrategyProviderPosition | null;
  readonly buyCount: number;
  readonly state: Readonly<Record<string, unknown>>;
}

export interface StrategyProviderDecision {
  readonly action: 'buy' | 'sell' | 'hold';
  readonly reason: string;
  readonly nextState?: Record<string, unknown>;
}

/**
 * Generic strategy boundary consumed by `PaperRunner`.
 *
 * `sandbox-core` deliberately does not import `@nexter/strategies`; the API
 * worker adapts the shared registry to this interface and passes it in.
 */
export interface StrategyDecisionProvider {
  readonly key: string;
  readonly version: number;
  evaluate(context: StrategyProviderContext): StrategyProviderDecision;
}

export function change24hPct(candles: readonly { close: string }[]): string | null {
  if (candles.length < 25) return null;
  const last = candles[candles.length - 1] as { close: string };
  const base = candles[candles.length - 25] as { close: string };
  const baseValue = new Decimal(base.close);
  if (baseValue.lte(0)) return null;
  return new Decimal(last.close).minus(baseValue).div(baseValue).mul(100).toFixed(4);
}
