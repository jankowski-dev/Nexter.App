import { describe, expect, it } from 'vitest';
import {
  TOKEN_CHART_RANGES,
  tokenChartRangeCaption,
  tokenChartRangeLabel,
} from './token-price-chart';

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

  it('labels hourly ranges in hours and days, not raw point counts as days', () => {
    expect(tokenChartRangeCaption('hour', 1, 24)).toBe('24 ч');
    expect(tokenChartRangeCaption('hour', 7, 168)).toBe('7 дн.');
    expect(tokenChartRangeCaption('day', 30, 28)).toBe('28 дн.');
  });
});
