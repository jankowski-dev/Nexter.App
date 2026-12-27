import { MiniLineChart } from '@/components/charts/mini-line-chart';
import { sampleWeeklyPoints } from '@/lib/weekly-chart';
import type { WatchlistChartPoint } from '@nexter/contracts';
import type { ReactNode } from 'react';

export function WeeklyPriceChart({
  points: sourcePoints = [],
  className,
  compact = false,
}: {
  points?: readonly WatchlistChartPoint[];
  className?: string;
  compact?: boolean;
}) {
  const weekly = sampleWeeklyPoints(sourcePoints);
  const points = weekly.map((point) => ({
    label: point.date,
    value: Number(point.priceUsd),
  }));
  const positive = points.length > 1 && (points.at(-1)?.value ?? 0) >= (points[0]?.value ?? 0);
  const placeholderHeight = compact ? 'h-11' : 'h-20';

  let content: ReactNode;
  if (points.length < 2) {
    content = (
      <div
        className={`flex ${placeholderHeight} items-center justify-center rounded-lg border border-zinc-100 bg-zinc-50 px-1 text-center text-[9px] leading-tight text-zinc-400`}
      >
        Нет данных
      </div>
    );
  } else {
    content = (
      <>
        <MiniLineChart
          points={points}
          height={compact ? 44 : 80}
          color={positive ? 'var(--positive)' : 'var(--negative)'}
          compact={compact}
        />
        {compact ? null : (
          <div className="mt-0.5 flex items-center justify-between text-[9px] text-zinc-400">
            <span>3 мес</span>
            <span>{weekly.length >= 12 ? '12 недель' : `${weekly.length} нед.`}</span>
          </div>
        )}
      </>
    );
  }

  return <div className={className}>{content}</div>;
}
