import type { BotCandle } from '@nexter/contracts';
import { strategyByKey } from '@nexter/strategies';
import type { StrategyDecisionProvider, StrategyProviderContext } from '@nexter/sandbox-core';

export interface ReplayStrategyConfig {
  readonly key: string;
  readonly version: number;
  readonly params: Record<string, unknown>;
}

/**
 * Adapts one code-registry strategy to the generic provider consumed by
 * `sandbox-core`. The run's frozen version must still match the code version;
 * a stale version fails closed instead of silently using different logic.
 */
export function createStrategyProvider(config: ReplayStrategyConfig): StrategyDecisionProvider {
  const definition = strategyByKey.get(config.key);
  if (!definition) throw new Error(`Unknown sandbox strategy "${config.key}"`);
  if (definition.version !== config.version) {
    throw new Error(
      `Strategy ${config.key} version ${config.version} is not available (current ${definition.version})`,
    );
  }
  const params = definition.parseParams(config.params);

  return {
    key: config.key,
    version: config.version,
    evaluate(context: StrategyProviderContext) {
      const candles: BotCandle[] = context.candles.map((candle) => ({
        date: new Date(candle.openTime).toISOString(),
        openUsd: candle.open,
        highUsd: candle.high,
        lowUsd: candle.low,
        closeUsd: candle.close,
        volumeUsd: candle.volumeUsd,
      }));

      return definition.evaluate({
        now: new Date(context.clockTime),
        params,
        priceUsd: context.priceUsd,
        change24hPct: context.change24hPct,
        history: context.history.map((sample) => ({
          priceUsd: sample.priceUsd,
          capturedAt: new Date(sample.capturedAt),
        })),
        candles,
        position: context.position,
        buyCount: context.buyCount,
        state: context.state,
      });
    },
  };
}
