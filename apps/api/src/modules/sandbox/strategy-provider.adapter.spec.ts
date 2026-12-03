import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER_SETTINGS, DEFAULT_SETTINGS, type Candle } from '@nexter/sandbox-core';
import { createStrategyProvider } from './strategy-provider.adapter';
import { InlineReplayExecutor } from './sandbox-replay.executor';

const START = Date.UTC(2026, 0, 1);

function context(
  overrides: Partial<Parameters<ReturnType<typeof createStrategyProvider>['evaluate']>[0]> = {},
) {
  return {
    tokenId: 'token',
    clockTime: START + 60 * 3_600_000,
    priceUsd: '1.20',
    change24hPct: '2.0000',
    history: Array.from({ length: 80 }, (_, index) => ({
      priceUsd: (1 + index * 0.002).toFixed(8),
      capturedAt: START + index * 3_600_000,
    })),
    candles: [],
    position: null,
    buyCount: 0,
    state: {},
    ...overrides,
  };
}

describe('createStrategyProvider', () => {
  it('maps the shared strategy definition into the sandbox provider shape', () => {
    const provider = createStrategyProvider({
      key: 'momentum_breakout',
      version: 1,
      params: { fastPeriod: 5, slowPeriod: 20 },
    });
    const decision = provider.evaluate(context());

    expect(decision.action).toBe('buy');
    expect(decision.reason.length).toBeGreaterThan(0);
  });

  it('fails closed for an unknown key or stale version', () => {
    expect(() => createStrategyProvider({ key: 'missing', version: 1, params: {} })).toThrow(
      'Unknown sandbox strategy',
    );
    expect(() =>
      createStrategyProvider({ key: 'momentum_breakout', version: 99, params: {} }),
    ).toThrow('is not available');
  });

  it('rejects invalid parameters before the run starts', () => {
    expect(() =>
      createStrategyProvider({
        key: 'momentum_breakout',
        version: 1,
        params: { fastPeriod: 50, slowPeriod: 20 },
      }),
    ).toThrow();
  });
});

describe('InlineReplayExecutor factory path', () => {
  it('executes a replay with one strategy provider', async () => {
    const start = Date.UTC(2026, 0, 1);
    const candles: Candle[] = Array.from({ length: 80 }, (_, index) => {
      const close = 1 + index * 0.005;
      return {
        tokenId: 'token',
        timeframe: '1h',
        openTime: start + index * 3_600_000,
        open: close.toFixed(8),
        high: (close * 1.001).toFixed(8),
        low: (close * 0.999).toFixed(8),
        close: close.toFixed(8),
        volumeUsd: '100000',
      };
    });

    const report = await new InlineReplayExecutor().run({
      runId: 'factory-run',
      seed: 7,
      configVersion: 'config-v1',
      dataSnapshotId: 'snapshot-v1',
      tokenIds: ['token'],
      candles,
      settings: DEFAULT_SETTINGS,
      paper: DEFAULT_PAPER_SETTINGS,
      initialCapitalUsd: '1000.00',
      evaluateFrom: start,
      strategy: { key: 'momentum_breakout', version: 1, params: {} },
    });

    expect(report.intentJournal.some((intent) => intent.side === 'buy')).toBe(true);
    expect(report.trades.every((trade) => trade.strategyKey === 'momentum_breakout')).toBe(true);
  });
});
