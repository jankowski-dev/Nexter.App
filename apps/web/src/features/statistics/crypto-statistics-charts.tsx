import { chartPalette } from './crypto-statistics-chart-theme';
import { formatSignedUsd, formatUsd, formatUsdCompact, pluralizeRu } from '@/lib/format';
import { useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from 'recharts';

export interface BarDatum {
  key: string;
  label: string;
  realized: number;
  tradesCount: number;
  feesUsd: string;
}

export interface LineDatum {
  label: string;
  value: number;
}

function toolbarPath(
  x: number,
  width: number,
  top: number,
  bottom: number,
  radius: number,
  up: boolean,
) {
  const r = Math.min(radius, width / 2, Math.abs(bottom - top));
  if (Math.abs(bottom - top) < 0.5) return '';
  if (up) {
    return `M ${x} ${bottom} L ${x} ${top + r} Q ${x} ${top} ${x + r} ${top} L ${x + width - r} ${top} Q ${x + width} ${top} ${x + width} ${top + r} L ${x + width} ${bottom} Z`;
  }
  return `M ${x} ${top} L ${x} ${bottom - r} Q ${x} ${bottom} ${x + r} ${bottom} L ${x + width - r} ${bottom} Q ${x + width} ${bottom} ${x + width} ${bottom - r} L ${x + width} ${top} Z`;
}

function RoundedBar(props: BarShapeProps) {
  const { x, y, width, height, fill } = props;
  const payload = props.payload as unknown as BarDatum | undefined;
  const value = Number(payload?.realized ?? 0);
  const path = toolbarPath(x, width, y, y + height, 5, value >= 0);
  if (!path) return null;
  return <path d={path} fill={fill} className="cs-lc-bar" />;
}

function BarTooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipContentProps<number, string>['payload'];
}) {
  if (!active || !payload?.length) return null;
  const datum = payload[0]?.payload as unknown as BarDatum | undefined;
  if (!datum) return null;
  const tone = datum.realized >= 0 ? 'pos' : 'neg';
  return (
    <div className="cs-lc-tooltip">
      <div className="cs-lc-tip-label">{datum.label}</div>
      <div className={`cs-lc-tip-value ${tone}`}>
        <i className={`cs-lc-dot ${tone}`} />
        {formatSignedUsd(String(datum.realized))}
      </div>
      <div className="cs-lc-tip-meta">
        {datum.tradesCount} {pluralizeRu(datum.tradesCount, 'сделка', 'сделки', 'сделок')} ·
        комиссии {formatUsd(datum.feesUsd)}
      </div>
    </div>
  );
}

export function StatisticsBarChart({
  data,
  emptyText = 'Нет реализованных сделок за выбранный период',
}: {
  data: BarDatum[];
  emptyText?: string;
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (data.length === 0) {
    return <div className="cs-empty-chart">{emptyText}</div>;
  }
  const total = data.reduce((sum, item) => sum + item.realized, 0);
  return (
    <div className="cs-lc-shell">
      <div className="cs-lc-legend">
        <span className="cs-lc-legend-item">
          <i className="cs-lc-dot pos" />
          Прибыль
        </span>
        <span className="cs-lc-legend-item">
          <i className="cs-lc-dot neg" />
          Убыток
        </span>
        <span className="cs-lc-legend-total">
          Итого за период{' '}
          <b className={total > 0 ? 'pos' : total < 0 ? 'neg' : undefined}>
            {formatSignedUsd(total.toFixed(2))}
          </b>
        </span>
      </div>
      <div
        className="cs-lc-chart-height"
        role="img"
        aria-label={`Реализованный PL по периодам: ${data.length} ${pluralizeRu(
          data.length,
          'период',
          'периода',
          'периодов',
        )}, итого ${formatSignedUsd(total.toFixed(2))}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 8, bottom: 4, left: 0 }}>
            <defs>
              <linearGradient id={`cs-pos-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chartPalette.positiveTop} />
                <stop offset="100%" stopColor={chartPalette.positiveBottom} />
              </linearGradient>
              <linearGradient id={`cs-neg-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chartPalette.negativeTop} />
                <stop offset="100%" stopColor={chartPalette.negativeBottom} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={chartPalette.grid} strokeDasharray="3 5" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: chartPalette.axis, fontSize: 10 }}
              interval="preserveStartEnd"
              minTickGap={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: chartPalette.axis, fontSize: 10 }}
              tickFormatter={(value: number) => formatUsdCompact(String(value))}
              width={58}
            />
            <ReferenceLine y={0} stroke={chartPalette.zero} strokeWidth={1.2} />
            <Tooltip
              cursor={{ fill: 'rgba(101, 83, 240, 0.06)' }}
              content={(props) => (
                <BarTooltipContent active={props.active} payload={props.payload} />
              )}
              wrapperStyle={{ outline: 'none', zIndex: 5 }}
            />
            <Bar
              dataKey="realized"
              maxBarSize={44}
              isAnimationActive
              animationDuration={550}
              shape={(props: BarShapeProps) => <RoundedBar {...props} />}
            >
              {data.map((entry) => (
                <Cell
                  key={entry.key}
                  fill={
                    entry.realized >= 0
                      ? `url(#cs-pos-${gradientId})`
                      : `url(#cs-neg-${gradientId})`
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function EquityTooltipContent({
  active,
  payload,
  mode,
}: {
  active?: boolean;
  payload?: TooltipContentProps<number, string>['payload'];
  mode: 'equity' | 'pnl';
}) {
  if (!active || !payload?.length) return null;
  const datum = payload[0]?.payload as unknown as LineDatum | undefined;
  if (!datum) return null;
  return (
    <div className="cs-lc-tooltip">
      <div className="cs-lc-tip-label">{datum.label}</div>
      <div className="cs-lc-tip-value">
        <i className="cs-lc-dot violet" />
        {mode === 'equity' ? formatUsd(String(datum.value)) : formatSignedUsd(String(datum.value))}
      </div>
    </div>
  );
}

export function StatisticsLineChart({
  data,
  mode = 'equity',
  emptyText = 'Нет данных для графика',
}: {
  data: LineDatum[];
  mode?: 'equity' | 'pnl';
  emptyText?: string;
}) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (data.length === 0) {
    return <div className="cs-empty-chart">{emptyText}</div>;
  }
  return (
    <div
      className="cs-lc-chart-height cs-equity-chart"
      role="img"
      aria-label={
        mode === 'equity'
          ? `График капитала портфеля: ${data.length} ${pluralizeRu(
              data.length,
              'точка',
              'точки',
              'точек',
            )}`
          : `График накопленного реализованного PL: ${data.length} ${pluralizeRu(
              data.length,
              'точка',
              'точки',
              'точек',
            )}`
      }
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 16, right: 14, bottom: 4, left: 0 }}>
          <defs>
            <linearGradient id={`cs-area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chartPalette.equity} stopOpacity={0.24} />
              <stop offset="100%" stopColor={chartPalette.equity} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={chartPalette.grid} strokeDasharray="3 5" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: chartPalette.axis, fontSize: 10 }}
            interval="preserveStartEnd"
            minTickGap={18}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: chartPalette.axis, fontSize: 10 }}
            tickFormatter={(value: number) => formatUsdCompact(String(value))}
            width={58}
            domain={['auto', 'auto']}
          />
          <Tooltip
            content={(props) => (
              <EquityTooltipContent active={props.active} payload={props.payload} mode={mode} />
            )}
            wrapperStyle={{ outline: 'none', zIndex: 5 }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={chartPalette.equity}
            strokeWidth={2.2}
            fill={`url(#cs-area-${gradientId})`}
            isAnimationActive
            animationDuration={550}
            dot={
              data.length === 1
                ? { r: 4, fill: '#fff', stroke: chartPalette.equity, strokeWidth: 2.4 }
                : false
            }
            activeDot={{ r: 5, fill: '#fff', stroke: chartPalette.equity, strokeWidth: 2.4 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
