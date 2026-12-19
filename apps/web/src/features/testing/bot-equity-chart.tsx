import { LineChart } from '@/components/charts/line-chart';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { fetchBotEquity } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatDateTime,
  formatPct,
  formatSignedUsd,
  formatUsd,
  pnlTone,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

const RANGES = [1, 7, 30, 365] as const;

function rangeLabel(days: (typeof RANGES)[number]): string {
  return days === 1 ? '24ч' : days === 365 ? '1г' : `${days}д`;
}

export function BotEquityChart({
  botId,
  open,
  currentEquityUsd,
}: {
  botId: string;
  open: boolean;
  currentEquityUsd: string;
}) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const equity = useQuery({
    queryKey: ['trading-bot-equity', botId, days],
    queryFn: () => fetchBotEquity(botId, 1500, 0, days),
    enabled: Boolean(botId) && open,
    refetchInterval: 15_000,
  });

  const snapshotPoints = (equity.data?.data ?? []).map((point) => ({
    label: days <= 7 ? formatDateTime(point.capturedAt) : formatDate(point.capturedAt),
    value: Number(point.equityUsd),
  }));
  const liveValue = Number(currentEquityUsd);
  const points = (() => {
    if (!Number.isFinite(liveValue)) return snapshotPoints;
    const lastSnapshot = snapshotPoints.at(-1);
    if (lastSnapshot && Math.abs(lastSnapshot.value - liveValue) < 0.005) return snapshotPoints;
    return [...snapshotPoints, { label: 'Сейчас', value: liveValue }];
  })();
  const first = snapshotPoints[0]?.value;
  const current = Number.isFinite(liveValue) ? liveValue : snapshotPoints.at(-1)?.value;
  const change = first !== undefined && current !== undefined ? current - first : null;
  const changePct =
    first !== undefined && current !== undefined && first > 0
      ? ((current - first) / first) * 100
      : null;
  const positive = (change ?? 0) >= 0;

  return (
    <Card className="robot-card robot-chart-card">
      <div className="robot-chart-head">
        <div className="min-w-0">
          <h3 className="robot-card-title">Капитал робота</h3>
          <p className="robot-card-sub">Живой капитал = свободные стейблы + стоимость позиций</p>
        </div>
        <SegmentedControl
          value={String(days)}
          onChange={(value) => setDays(Number(value) as (typeof RANGES)[number])}
          options={RANGES.map((range) => ({
            value: String(range),
            label: rangeLabel(range),
            testId: `bot-chart-range-${range}`,
          }))}
          ariaLabel="Период графика капитала"
          size="sm"
          tone="sky"
        />
      </div>

      {current !== undefined ? (
        <div className="robot-chart-meta">
          <span className="robot-chart-value">{formatUsd(String(current))}</span>
          {change !== null ? (
            <span className={cn('robot-chart-change', pnlTone(String(change)))}>
              {formatSignedUsd(String(change))}
              {changePct !== null ? ` · ${formatPct(String(changePct))}` : ''}
            </span>
          ) : null}
          {change !== null ? (
            <span className="robot-chart-range">изменение за {rangeLabel(days)}</span>
          ) : null}
        </div>
      ) : null}

      {equity.isPending ? (
        <div className="robot-chart-skeleton" />
      ) : equity.isError ? (
        <p className="robot-chart-message robot-chart-message--error">
          {toRussianError(equity.error, 'Не удалось загрузить капитал')}
        </p>
      ) : points.length < 2 ? (
        <p className="robot-chart-message">Недостаточно снимков капитала за выбранный период.</p>
      ) : (
        <div className="robot-chart-canvas">
          <LineChart
            points={points}
            height={150}
            color={positive ? 'var(--positive)' : 'var(--negative)'}
            strokeWidth={2.2}
            formatValue={(value) => formatUsd(String(value))}
          />
        </div>
      )}
    </Card>
  );
}
