import { describe, expect, it } from 'vitest';
import { splitUnrealizedPnl } from './unrealized-split';

describe('split unrealized P&L by group', () => {
  it('keeps a winning and a losing group of the same token separate', () => {
    const split = splitUnrealizedPnl(['25', '-25']);
    expect(split.positive.toFixed(8)).toBe('25.00000000');
    expect(split.negative.toFixed(8)).toBe('25.00000000');
  });

  it('sums multiple winners and losers', () => {
    const split = splitUnrealizedPnl(['150', '-80', '10', '-0.6']);
    expect(split.positive.toFixed(8)).toBe('160.00000000');
    expect(split.negative.toFixed(8)).toBe('80.60000000');
  });

  it('ignores missing and malformed values', () => {
    const split = splitUnrealizedPnl([null, undefined, '', 'nope', '0']);
    expect(split.positive.toFixed(8)).toBe('0.00000000');
    expect(split.negative.toFixed(8)).toBe('0.00000000');
  });
});
