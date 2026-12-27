import { describe, expect, it } from 'vitest';
import type { WatchlistEntry } from '@nexter/contracts';
import {
  SIGNAL_MARKET_TODAY_LIMIT,
  signalMarketTodayEntries,
  signalMarketTodayQueryKey,
} from './signal-market';

function entry(id: string, change24hPct: string | null): WatchlistEntry {
  return {
    id,
    change24hPct,
    asset: { symbol: id.toUpperCase(), name: id },
  } as WatchlistEntry;
}

describe('signal market today helper', () => {
  it('keeps the mock tile count at seven', () => {
    expect(SIGNAL_MARKET_TODAY_LIMIT).toBe(7);
  });

  it('returns the first seven favorites in watchlist order without 24h sorting', () => {
    const entries = [
      entry('a', '-5.0'),
      entry('b', '12.0'),
      entry('c', null),
      entry('d', '3.0'),
      entry('e', '-1.0'),
      entry('f', '9.0'),
      entry('g', '0.5'),
      entry('h', '20.0'),
      entry('i', '4.0'),
    ];
    expect(signalMarketTodayEntries(entries).map((item) => item.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
      'f',
      'g',
    ]);
  });

  it('returns all entries when fewer than seven favorites exist', () => {
    const entries = [entry('a', '-2.0'), entry('b', '1.0')];
    expect(signalMarketTodayEntries(entries).map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('keys market queries by the default group id', () => {
    expect(signalMarketTodayQueryKey('group-1')).toEqual(['signal-market-today', 'group-1']);
  });
});
