import type { WatchlistChartPoint } from '@nexter/contracts';
import { decimal } from '../../shared/money/decimal';

export interface ChartMetrics {
  change90dPct: string | null;
  sparkline: WatchlistChartPoint[];
}

export const EMPTY_CHART_METRICS: ChartMetrics = { change90dPct: null, sparkline: [] };

export function sampleWeeklyPoints(
  points: readonly WatchlistChartPoint[],
  count = 12,
): WatchlistChartPoint[] {
  if (count <= 0 || points.length === 0) return [];
  const sorted = [...points].sort((left, right) => left.date.localeCompare(right.date));
  if (sorted.length <= count) return sorted;

  const result: WatchlistChartPoint[] = [];
  const last = sorted.length - 1;
  for (let index = 0; index < count; index += 1) {
    const point = sorted[Math.round((index * last) / (count - 1))];
    if (point) result.push(point);
  }
  return result;
}

export function historyChange(points: readonly WatchlistChartPoint[], days: number): string | null {
  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const window = points.filter((point) => point.date >= cutoff);
  const first = window[0];
  const last = window.at(-1);
  if (!first || !last || first.date === last.date) return null;

  const start = decimal(first.priceUsd);
  const end = decimal(last.priceUsd);
  if (!start.isFinite() || !end.isFinite() || start.lte(0)) return null;
  return end.div(start).minus(1).times(100).toFixed(4);
}

export function chartMetricsFromHistory(points: readonly WatchlistChartPoint[]): ChartMetrics {
  if (points.length < 2) return EMPTY_CHART_METRICS;

  const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
  const window = points.filter((point) => point.date >= cutoff);
  if (window.length < 2) return EMPTY_CHART_METRICS;

  return {
    change90dPct: historyChange(window, 90),
    sparkline: sampleWeeklyPoints(window),
  };
}
