import { LineChart } from '@/components/charts/line-chart';
import { Button } from '@/components/ui/button';
import { fetchPortfolioAssetChart, fetchWatchlistChart } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatPrice } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

const RANGES = [1, 7, 30, 90, 180, 365] as const;

export const TOKEN_CHART_RANGES = RANGES;

export function tokenChartRangeLabel(days: number): string {
  return days === 365 ? '1г' : `${days}д`;
}

export function tokenChartRangeCaption(
  granularity: 'hour' | 'day' | undefined,
  days: number,
  points: number,
): string {
  if (granularity === 'hour') return days === 1 ? '24 ч' : `${days} дн.`;
  return `${points} дн.`;
}

function chartPointLabel(date: string, days: number): string {
  if (days <= 7 && date.includes('T')) {
    return new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(date));
  }
  return date;
}

export function TokenPriceChart({
  entryId,
  assetId,
}: {
  entryId?: string | null;
  assetId?: string;
}) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);

  const chartKey = entryId ?? assetId ?? '';
  const chart = useQuery({
    queryKey: ['token-chart', chartKey, days],
    queryFn: () =>
      entryId
        ? fetchWatchlistChart(entryId, days)
        : fetchPortfolioAssetChart(assetId as string, days),
    enabled: Boolean(chartKey),
    staleTime: 5 * 60 * 1000,
  });

  const points =
    chart.data?.points.map((point) => ({
      label: chartPointLabel(point.date, days),
      value: Number(point.priceUsd),
    })) ?? [];
  const positive = points.length > 1 && (points.at(-1)?.value ?? 0) >= (points[0]?.value ?? 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            График стоимости
          </div>
          {chart.data ? (
            <div className="text-xs text-zinc-500">
              {chart.data.points.length > 0
                ? `${tokenChartRangeCaption(chart.data.granularity, chart.data.days, chart.data.points.length)} · ${chart.data.source === 'geckoterminal' ? 'GeckoTerminal' : chart.data.source === 'coingecko' ? 'CoinGecko' : chart.data.source === 'manual' ? 'ручные цены' : 'нет данных'}`
                : 'Нет исторических данных'}
            </div>
          ) : null}
        </div>
        <div className="flex gap-1">
          {RANGES.map((range) => (
            <Button
              key={range}
              type="button"
              variant={days === range ? 'primary' : 'secondary'}
              className="h-7 px-2 text-xs"
              onClick={() => setDays(range)}
            >
              {tokenChartRangeLabel(range)}
            </Button>
          ))}
        </div>
      </div>

      {chart.isPending ? (
        <div className="mt-3 h-40 animate-pulse rounded-lg bg-zinc-100" />
      ) : chart.isError ? (
        <p className="mt-3 text-sm text-red-700">
          {toRussianError(chart.error, 'Не удалось загрузить график')}
        </p>
      ) : points.length < 2 ? (
        <p className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-500">
          Недостаточно исторических данных: источник пока не отдал дневные цены.
        </p>
      ) : (
        <div className="mt-2">
          <LineChart
            points={points}
            height={220}
            color={positive ? 'var(--positive)' : 'var(--negative)'}
            formatValue={(value) => formatPrice(String(value))}
            formatTick={(value) => formatPrice(String(value))}
          />
        </div>
      )}
    </div>
  );
}
