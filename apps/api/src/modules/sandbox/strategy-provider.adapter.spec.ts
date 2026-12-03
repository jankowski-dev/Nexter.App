import { describe, expect, it } from 'vitest';
import { createStrategyProvider } from './strategy-provider.adapter';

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
