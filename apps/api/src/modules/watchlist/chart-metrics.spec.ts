import { describe, expect, it } from 'vitest';
import { chartMetricsFromHistory, sampleWeeklyPoints } from './chart-metrics';

function dateDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

describe('chart metrics', () => {
  it('samples twelve weekly points and keeps the first and last', () => {
    const points = Array.from({ length: 90 }, (_, index) => ({
      date: dateDaysAgo(89 - index),
      priceUsd: String(100 + index),
    }));

    const sampled = sampleWeeklyPoints(points);

    expect(sampled).toHaveLength(12);
    expect(sampled[0]).toBe(points[0]);
    expect(sampled.at(-1)).toBe(points.at(-1));
  });

  it('computes the three-month change from the cached history', () => {
    const points = Array.from({ length: 91 }, (_, index) => ({
      date: dateDaysAgo(90 - index),
      priceUsd: String(100 + index),
    }));

    const metrics = chartMetricsFromHistory(points);

    expect(metrics.change90dPct).toBe('90.0000');
    expect(metrics.sparkline).toHaveLength(12);
  });

  it('returns empty metrics when there are too few points', () => {
    expect(chartMetricsFromHistory([{ date: dateDaysAgo(1), priceUsd: '1' }])).toEqual({
      change90dPct: null,
      sparkline: [],
    });
  });
});
