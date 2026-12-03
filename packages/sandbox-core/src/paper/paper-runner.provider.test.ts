import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../decision/defaults';
import type { StrategyDecisionProvider } from '../decision/strategy-provider';
import { MemoryEventLog } from '../events/memory-event-log';
import { TIMEFRAME_MS } from '../timeframes';
import type { Candle } from '../types';
import { DEFAULT_PAPER_SETTINGS } from './defaults';
import { PaperRunner } from './paper-runner';
import { runPaperFromCandles } from './run-paper';
import type { RunPaperFromCandlesInput } from './types';

const HOUR = TIMEFRAME_MS['1h'] as number;
const START = Date.UTC(2026, 0, 1);

function candles(closes: readonly number[]): Candle[] {
  return closes.map((close, index) => ({
    tokenId: 'token',
    timeframe: '1h',
    openTime: START + index * HOUR,
    open: close.toFixed(8),
    high: (close * 1.001).toFixed(8),
    low: (close * 0.999).toFixed(8),
    close: close.toFixed(8),
    volumeUsd: '100000',
  }));
}

function provider(evaluate: StrategyDecisionProvider['evaluate']): StrategyDecisionProvider {
  return { key: 'momentum_breakout', version: 1, evaluate };
}

describe('PaperRunner strategy provider', () => {
  it('runs one strategy, sizes the buy by exposure and closes on its sell', async () => {
    const log = new MemoryEventLog();
    const closes = Array.from({ length: 30 }, (_, index) => 1 + index * 0.01);
    const result = await new PaperRunner(log).run({
      runId: 'provider-run',
      seed: 7,
      configVersion: 'config-v1',
      dataSnapshotId: 'snapshot-v1',
      tokenIds: ['token'],
      candles: candles(closes),
      settings: DEFAULT_SETTINGS,
      paper: DEFAULT_PAPER_SETTINGS,
      initialCapitalUsd: '1000.00',
      strategyProvider: provider((context) => {
        if (context.position) {
          if (Number(context.priceUsd) >= 1.1) return { action: 'sell', reason: 'test exit' };
          return { action: 'hold', reason: 'wait' };
        }
        if (context.state.entered) return { action: 'hold', reason: 'already traded' };
        return { action: 'buy', reason: 'test entry', nextState: { entered: true } };
      }),
    });

    const buy = result.intents.find((intent) => intent.side === 'buy');
    expect(buy).toMatchObject({
      strategyKey: 'momentum_breakout',
      strategyVersion: 1,
      requestedUsd: '200.00',
    });
    expect(result.ledger.closedTrades).toHaveLength(1);
    expect(result.ledger.closedTrades[0]).toMatchObject({
      strategyKey: 'momentum_breakout',
      strategyVersion: 1,
      status: 'closed',
    });
    expect(result.intents.some((intent) => intent.side === 'sell')).toBe(true);
  });

  it('records provider state between bars and never adds to an existing position', async () => {
    const log = new MemoryEventLog();
    const closes = Array.from({ length: 12 }, (_, index) => 1 + index * 0.001);
    const states: unknown[] = [];
    const result = await new PaperRunner(log).run({
      runId: 'provider-state-run',
      seed: 7,
      configVersion: 'config-v1',
      dataSnapshotId: 'snapshot-v1',
      tokenIds: ['token'],
      candles: candles(closes),
      settings: DEFAULT_SETTINGS,
      paper: DEFAULT_PAPER_SETTINGS,
      initialCapitalUsd: '1000.00',
      strategyProvider: provider((context) => {
        states.push(context.state);
        if (!context.position) {
          return { action: 'buy', reason: 'enter', nextState: { entered: true } };
        }
        return { action: 'buy', reason: 'would add', nextState: { entered: true } };
      }),
    });

    expect(states.some((state) => (state as { entered?: boolean }).entered === true)).toBe(true);
    expect(result.intents.filter((intent) => intent.side === 'buy')).toHaveLength(1);
    expect(result.ledger.closedTrades).toHaveLength(0);
  });

  it('does not create a buy below the minimum order', async () => {
    const log = new MemoryEventLog();
    const result = await new PaperRunner(log).run({
      runId: 'provider-small-run',
      seed: 7,
      configVersion: 'config-v1',
      dataSnapshotId: 'snapshot-v1',
      tokenIds: ['token'],
      candles: candles([1, 1.01, 1.02]),
      settings: { ...DEFAULT_SETTINGS, maxTokenExposurePct: 0.5, minOrderUsd: '10' },
      paper: DEFAULT_PAPER_SETTINGS,
      initialCapitalUsd: '1000.00',
      strategyProvider: provider(() => ({ action: 'buy', reason: 'too small' })),
    });

    expect(result.intents.filter((intent) => intent.side === 'buy')).toHaveLength(0);
  });
});

describe('provider-only replay boundary', () => {
  it('rejects a replay without a strategy provider at runtime', async () => {
    const input = {
      runId: 'required-provider',
      seed: 7,
      configVersion: 'config-v1',
      dataSnapshotId: 'snapshot-v1',
      tokenIds: ['token'],
      candles: candles([1, 1.01]),
      settings: DEFAULT_SETTINGS,
      paper: DEFAULT_PAPER_SETTINGS,
    } as RunPaperFromCandlesInput;

    await expect(runPaperFromCandles(input)).rejects.toMatchObject({
      code: 'PAPER_STRATEGY_PROVIDER_REQUIRED',
    });
  });
});
