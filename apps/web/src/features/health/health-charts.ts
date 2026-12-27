import type { HealthSleepPoint, HealthWeightPoint } from '@nexter/contracts';
import { daysBetween, fmtDayShort, fmtMonthShort, parseIsoDate } from './health-dates';

export interface ChartAxisTick {
  x: number;
  label: string;
  anchor: 'start' | 'middle' | 'end';
}

export interface WeightChartPoint {
  date: string;
  value: number;
  x: number;
  y: number;
  last: boolean;
}

export interface WeightChartDot extends WeightChartPoint {
  r: number;
}

export interface WeightChartGeometry {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  points: WeightChartPoint[];
  dots: WeightChartDot[];
  linePath: string;
  areaPath: string;
  goalY: number;
  goalLabel: string;
  minValue: number;
  maxValue: number;
  yTicks: Array<{ value: number; y: number }>;
  xTicks: ChartAxisTick[];
  firstLabel: string;
  lastLabel: string;
}

export interface SleepBar {
  label: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
  last: boolean;
}

export interface SleepChartGeometry {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  bars: SleepBar[];
  goalY: number;
  goalLabel: string;
  minValue: number;
  maxValue: number;
  yTicks: Array<{ value: number; y: number }>;
  xTicks: ChartAxisTick[];
  firstLabel: string;
  lastLabel: string;
  average: number;
}

export function mean(values: readonly number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + (Number(value) || 0), 0) / values.length;
}

export function monthAxisTicks(
  dates: readonly string[],
  xForIndex: (index: number) => number,
  width: number,
  padLeft: number,
  padRight: number,
  maxTicks = 8,
): ChartAxisTick[] {
  const ticks: Array<{ x: number; label: string }> = [];
  let lastKey = '';
  dates.forEach((iso, index) => {
    const parts = parseIsoDate(iso);
    if (!parts) return;
    const key = `${parts.y}-${parts.m}`;
    if (key === lastKey) return;
    lastKey = key;
    ticks.push({ x: xForIndex(index), label: fmtMonthShort(iso) });
  });

  let limited = ticks;
  if (ticks.length > maxTicks) {
    const step = Math.ceil(ticks.length / maxTicks);
    limited = ticks.filter((_, index) => index % step === 0 || index === ticks.length - 1);
  }

  const spaced: Array<{ x: number; label: string }> = [];
  limited.forEach((tick, index) => {
    const previous = spaced[spaced.length - 1];
    const isLast = index === limited.length - 1;
    if (!previous || tick.x - previous.x >= 40 || isLast) spaced.push(tick);
  });

  return spaced.map((tick) => ({
    x: tick.x,
    label: tick.label,
    anchor: tick.x < padLeft + 16 ? 'start' : tick.x > width - padRight - 16 ? 'end' : 'middle',
  }));
}

export function buildWeightChart(
  series: readonly HealthWeightPoint[],
  goal: number,
  width = 640,
  height = 206,
): WeightChartGeometry | null {
  if (!series.length) return null;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 32;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const values = series.map((point) => Number(point.weightKg));
  const minValue = Math.min(...values, goal) - 0.6;
  const maxValue = Math.max(...values, goal) + 0.6;
  const span = maxValue - minValue || 1;
  const xAt = (index: number) =>
    padLeft + (series.length === 1 ? plotWidth / 2 : (index / (series.length - 1)) * plotWidth);
  const yAt = (value: number) => padTop + ((maxValue - value) / span) * plotHeight;

  const points: WeightChartPoint[] = series.map((point, index) => ({
    date: point.date,
    value: Number(point.weightKg),
    x: xAt(index),
    y: yAt(Number(point.weightKg)),
    last: index === series.length - 1,
  }));

  const linePath = `M${points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' L')}`;
  const baseY = height - padBottom;
  const areaPath = `M${points[0]!.x.toFixed(1)},${baseY.toFixed(1)} L${points
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' L')} L${points[points.length - 1]!.x.toFixed(1)},${baseY.toFixed(1)} Z`;

  const dotStep = Math.max(1, Math.ceil(points.length / 12));
  const dots: WeightChartDot[] = points
    .filter((point, index) => point.last || index % dotStep === 0)
    .map((point) => ({ ...point, r: point.last ? 4 : 2.4 }));

  const spanDays = daysBetween(series[0]!.date, series[series.length - 1]!.date);
  const xTicks: ChartAxisTick[] =
    spanDays > 70
      ? monthAxisTicks(
          series.map((point) => point.date),
          xAt,
          width,
          padLeft,
          padRight,
        )
      : [
          { x: padLeft, label: fmtDayShort(series[0]!.date), anchor: 'start' },
          {
            x: width - padRight,
            label: fmtDayShort(series[series.length - 1]!.date),
            anchor: 'end',
          },
        ];

  return {
    width,
    height,
    padLeft,
    padRight,
    padTop,
    padBottom,
    points,
    dots,
    linePath,
    areaPath,
    goalY: yAt(goal),
    goalLabel: `цель ${goal.toFixed(1).replace('.', ',')} кг`,
    minValue,
    maxValue,
    yTicks: [
      { value: maxValue, y: padTop + 4 },
      { value: (maxValue + minValue) / 2, y: padTop + plotHeight / 2 + 4 },
      { value: minValue, y: baseY + 4 },
    ],
    xTicks,
    firstLabel: fmtDayShort(series[0]!.date),
    lastLabel: fmtDayShort(series[series.length - 1]!.date),
  };
}

export function bucketSleepSeries(
  series: readonly HealthSleepPoint[],
  maxBars = 96,
): Array<{ label: string; value: number }> {
  let bars = series.map((point) => ({ label: point.date, value: Number(point.hours) }));
  if (bars.length > maxBars) {
    const buckets: Array<{ label: string; value: number }> = [];
    for (let index = 0; index < bars.length; index += 7) {
      const chunk = bars.slice(index, index + 7);
      buckets.push({
        label: chunk[chunk.length - 1]!.label,
        value: mean(chunk.map((item) => item.value)),
      });
    }
    bars = buckets;
  }
  return bars;
}

export function buildSleepChart(
  series: readonly HealthSleepPoint[],
  goal: number,
  width = 640,
  height = 206,
): SleepChartGeometry | null {
  if (!series.length) return null;
  const bars = bucketSleepSeries(series);
  const padLeft = 40;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 32;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const values = bars.map((bar) => bar.value);
  const minValue = Math.min(...values, goal) - 0.5;
  const maxValue = Math.max(...values, goal) + 0.5;
  const span = maxValue - minValue || 1;
  const yAt = (value: number) => padTop + ((maxValue - value) / span) * plotHeight;
  const baseY = padTop + plotHeight;
  const slot = plotWidth / Math.max(1, bars.length);
  const barWidth = Math.max(2, Math.min(14, slot * 0.58));

  const geometryBars: SleepBar[] = bars.map((bar, index) => {
    const x = padLeft + slot * index + (slot - barWidth) / 2;
    const y = yAt(bar.value);
    return {
      label: bar.label,
      value: bar.value,
      x,
      y,
      width: barWidth,
      height: Math.max(1, baseY - y),
      last: index === bars.length - 1,
    };
  });

  const barSpan = daysBetween(bars[0]!.label, bars[bars.length - 1]!.label);
  const xForIndex = (index: number) => padLeft + slot * index + slot / 2;
  const xTicks: ChartAxisTick[] =
    barSpan > 70
      ? monthAxisTicks(
          bars.map((bar) => bar.label),
          xForIndex,
          width,
          padLeft,
          padRight,
        )
      : [
          { x: padLeft, label: fmtDayShort(bars[0]!.label), anchor: 'start' },
          { x: width - padRight, label: fmtDayShort(bars[bars.length - 1]!.label), anchor: 'end' },
        ];

  return {
    width,
    height,
    padLeft,
    padRight,
    padTop,
    padBottom,
    bars: geometryBars,
    goalY: yAt(goal),
    goalLabel: `цель ${goal.toFixed(1).replace('.', ',')} ч`,
    minValue,
    maxValue,
    yTicks: [
      { value: maxValue, y: padTop + 4 },
      { value: (maxValue + minValue) / 2, y: padTop + plotHeight / 2 + 4 },
      { value: minValue, y: baseY + 4 },
    ],
    xTicks,
    firstLabel: fmtDayShort(bars[0]!.label),
    lastLabel: fmtDayShort(bars[bars.length - 1]!.label),
    average: mean(values),
  };
}
