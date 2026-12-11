import { describe, expect, it } from 'vitest';
import { TOKEN_CHART_RANGES, tokenChartRangeLabel } from './token-price-chart';

describe('TokenPriceChart ranges', () => {
  it('adds 1-day and 7-day ranges to the existing chart windows', () => {
    expect([...TOKEN_CHART_RANGES]).toEqual([1, 7, 30, 90, 180, 365]);
    expect(TOKEN_CHART_RANGES.map(tokenChartRangeLabel)).toEqual([
      '1д',
      '7д',
      '30д',
      '90д',
      '180д',
      '1г',
    ]);
  });
});
