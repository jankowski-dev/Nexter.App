import { formatSignedUsd, formatUsdCompact } from '@/lib/format';
import { useId, useState } from 'react';

export interface PnlPoint {
  label: string;
  value: number;
}

const WIDTH = 780;
const HEIGHT = 280;
const PADDING = { top: 24, right: 24, bottom: 40, left: 68 };

function shortLabel(label: string): string {
  return (label.split(' ')[0] ?? label).slice(0, 3);
}

function tickLabel(value: number): string {
  return formatUsdCompact(String(value));
}

function segmentPath(x1: number, y1: number, x2: number, y2: number, zeroY: number): string {
  return `M ${x1} ${y1} L ${x2} ${y2} L ${x2} ${zeroY} L ${x1} ${zeroY} Z`;
}

export function MonthlyPnlChart({
  points,
  height = HEIGHT,
}: {
  points: PnlPoint[];
  height?: number;
}) {
  const gradientId = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState<number | null>(null);

  if (points.length === 0) {
    return <div className="py-12 text-center text-sm text-zinc-500">Нет данных</div>;
  }

  const values = points.map((point) => point.value);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = height - PADDING.top - PADDING.bottom;
  const baseline = PADDING.top + plotHeight;
  const step = points.length > 1 ? plotWidth / (points.length - 1) : 0;
  const x = (index: number) =>
    points.length > 1 ? PADDING.left + index * step : PADDING.left + plotWidth / 2;
  const y = (value: number) => PADDING.top + ((max - value) / span) * plotHeight;
  const zeroY = y(0);
  const ticks = Array.from(new Set([min, min / 2, 0, max / 2, max])).sort((a, b) => a - b);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            прибыль
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            убыток
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200/80 bg-gradient-to-b from-zinc-50/70 to-white p-2">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label="Реализованный P&L по месяцам"
          onMouseLeave={() => setHovered(null)}
        >
          <defs>
            <linearGradient id={`${gradientId}-positive`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--positive)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--positive)" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id={`${gradientId}-negative`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.34" />
            </linearGradient>
          </defs>

          {ticks.map((tick) => (
            <line
              key={tick}
              x1={PADDING.left}
              x2={WIDTH - PADDING.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--border)"
              strokeDasharray={tick === 0 ? undefined : '3 6'}
              strokeOpacity={tick === 0 ? 0.7 : 0.55}
              strokeWidth="1"
            />
          ))}

          {Array.from(new Set([min, 0, max])).map((tick) => (
            <text
              key={tick}
              x={PADDING.left - 10}
              y={y(tick) + 3}
              textAnchor="end"
              fontSize="10"
              fill="var(--text-soft)"
            >
              {tickLabel(tick)}
            </text>
          ))}

          {points.slice(1).map((point, index) => {
            const previous = points[index]!;
            const x1 = x(index);
            const x2 = x(index + 1);
            const y1 = y(previous.value);
            const y2 = y(point.value);
            const previousPositive = previous.value >= 0;
            const currentPositive = point.value >= 0;
            const crossing =
              (previous.value > 0 && point.value < 0) || (previous.value < 0 && point.value > 0);

            if (crossing) {
              const ratio = previous.value / (previous.value - point.value);
              const crossX = x1 + (x2 - x1) * ratio;
              const firstTone = previousPositive ? 'positive' : 'negative';
              const secondTone = previousPositive ? 'negative' : 'positive';

              return (
                <g key={`${point.label}-${index}`}>
                  <path
                    d={segmentPath(x1, y1, crossX, zeroY, zeroY)}
                    fill={`url(#${gradientId}-${firstTone})`}
                  />
                  <path
                    d={segmentPath(crossX, zeroY, x2, y2, zeroY)}
                    fill={`url(#${gradientId}-${secondTone})`}
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={crossX}
                    y2={zeroY}
                    stroke={previousPositive ? 'var(--positive)' : 'var(--negative)'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <line
                    x1={crossX}
                    y1={zeroY}
                    x2={x2}
                    y2={y2}
                    stroke={currentPositive ? 'var(--positive)' : 'var(--negative)'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              );
            }

            const tone = currentPositive ? 'positive' : 'negative';
            return (
              <g key={`${point.label}-${index}`}>
                <path d={segmentPath(x1, y1, x2, y2, zeroY)} fill={`url(#${gradientId}-${tone})`} />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={currentPositive ? 'var(--positive)' : 'var(--negative)'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          <line
            x1={PADDING.left}
            x2={WIDTH - PADDING.right}
            y1={baseline}
            y2={baseline}
            stroke="var(--border)"
            strokeWidth="1"
          />

          {points.map((point, index) => (
            <g key={`${point.label}-${index}`}>
              <circle
                cx={x(index)}
                cy={y(point.value)}
                r={hovered === index ? 4.5 : 3.5}
                fill={point.value >= 0 ? 'var(--positive)' : 'var(--negative)'}
                stroke="var(--surface)"
                strokeWidth="1.5"
              />
              <text
                x={x(index)}
                y={height - 14}
                textAnchor="middle"
                fontSize="10"
                fill="var(--text-soft)"
              >
                {shortLabel(point.label)}
              </text>
              <circle
                cx={x(index)}
                cy={y(point.value)}
                r="12"
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${point.label}: ${formatSignedUsd(String(point.value))}`}
                className="outline-none"
                onMouseEnter={() => setHovered(index)}
                onFocus={() => setHovered(index)}
                onBlur={() => setHovered((current) => (current === index ? null : current))}
              />
            </g>
          ))}

          {hovered !== null
            ? (() => {
                const point = points[hovered]!;
                const cx = x(hovered);
                const cy = y(point.value);
                const width = 132;
                const tooltipHeight = 44;
                const tooltipX = Math.min(
                  Math.max(cx - width / 2, PADDING.left),
                  WIDTH - PADDING.right - width,
                );
                const tooltipY =
                  cy - tooltipHeight - 12 < PADDING.top ? cy + 14 : cy - tooltipHeight - 12;

                return (
                  <g data-testid="pnl-tooltip" pointerEvents="none">
                    <rect
                      x={tooltipX}
                      y={tooltipY}
                      width={width}
                      height={tooltipHeight}
                      rx="8"
                      fill="var(--surface)"
                      stroke="var(--border)"
                    />
                    <text x={tooltipX + 10} y={tooltipY + 16} fontSize="9" fill="var(--text-soft)">
                      {point.label}
                    </text>
                    <text
                      x={tooltipX + 10}
                      y={tooltipY + 33}
                      fontSize="11"
                      fontWeight="600"
                      fill={point.value >= 0 ? 'var(--positive)' : 'var(--negative)'}
                    >
                      {formatSignedUsd(String(point.value))}
                    </text>
                  </g>
                );
              })()
            : null}
        </svg>
      </div>
    </div>
  );
}
