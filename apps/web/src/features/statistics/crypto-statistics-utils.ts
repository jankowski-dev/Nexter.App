import type {
  StatisticsAsset,
  StatisticsBucket,
  StatisticsEquityPoint,
  StatisticsPreset,
  StatisticsSummary,
} from '@nexter/contracts';

export const statisticsPeriods: ReadonlyArray<{
  value: StatisticsPreset;
  label: string;
  bucketHint: string;
}> = [
  { value: 'day', label: 'Сегодня', bucketHint: 'Детализация по 4 часам' },
  { value: 'week', label: 'Неделя', bucketHint: 'Детализация по дням' },
  { value: 'month', label: 'Месяц', bucketHint: 'Детализация по 3 дням' },
  { value: 'ytd', label: 'Текущий год', bucketHint: 'Детализация по месяцам' },
  { value: 'year', label: 'Последний год', bucketHint: 'Детализация по месяцам' },
  { value: 'all', label: 'Всё время', bucketHint: 'Детализация по месяцам' },
];

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export function statisticsBucketHint(preset: StatisticsPreset): string {
  return statisticsPeriods.find((item) => item.value === preset)?.bucketHint ?? 'Детализация';
}

export function emptyTradesText(preset: StatisticsPreset): string {
  return preset === 'day'
    ? 'За сегодня реализованных сделок не было'
    : 'Нет реализованных сделок за выбранный период';
}

function dateParts(value: string): { year: number; month: number; day: number } {
  const [year, month, day] = value.split('-').map(Number);
  return { year: year ?? 1970, month: month ?? 1, day: day ?? 1 };
}

function formatDayMonth(value: string, includeYear: boolean): string {
  const { year, month, day } = dateParts(value);
  const monthName = MONTHS_GENITIVE[month - 1] ?? '';
  return `${day} ${monthName}${includeYear ? ` ${year}` : ''}`;
}

export function formatPeriodRange(period: {
  from: string | null;
  to: string | null;
  timezone: string;
}): string {
  if (!period.from && !period.to) return 'За всё время';
  if (!period.from) return `до ${formatDayMonth(period.to ?? '', true)}`;
  if (!period.to || period.from === period.to) return formatDayMonth(period.from, true);
  const fromDate = dateParts(period.from);
  const toDate = dateParts(period.to);
  if (fromDate.year === toDate.year && fromDate.month === toDate.month) {
    return `${fromDate.day} — ${formatDayMonth(period.to, true)}`;
  }
  if (fromDate.year === toDate.year) {
    return `${formatDayMonth(period.from, false)} — ${formatDayMonth(period.to, true)}`;
  }
  return `${formatDayMonth(period.from, true)} — ${formatDayMonth(period.to, true)}`;
}

export function formatPercentPlain(value: string | null | undefined, digits = 1): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${number.toLocaleString('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function formatAverageHolding(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${number.toLocaleString('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} дн.`;
}

export function formatSignedDeltaUsd(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const absolute = Math.abs(number).toLocaleString('ru-RU', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${absolute}`;
}

export function formatSignedPp(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${Math.abs(number).toLocaleString('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} п.п.`;
}

export function formatSignedRatioDelta(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${Math.abs(number).toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSignedPercent(value: string | null | undefined, digits = 1): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${Math.abs(number).toLocaleString('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

export function toneFromValue(value: string | number | null | undefined): 'pos' | 'neg' | 'flat' {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return 'flat';
  return number > 0 ? 'pos' : 'neg';
}

export interface ChartDatum {
  label: string;
  value: number;
}

export function equityChartData(points: readonly StatisticsEquityPoint[]): ChartDatum[] {
  return points
    .map((point) => ({ label: point.label, value: Number(point.equityUsd) }))
    .filter((point) => Number.isFinite(point.value));
}

export function cumulativePnlChartData(buckets: readonly StatisticsBucket[]): ChartDatum[] {
  let total = 0;
  return buckets.map((bucket) => {
    total += Number(bucket.realizedPnlUsd) || 0;
    return { label: bucket.label, value: total };
  });
}

export function barChartData(buckets: readonly StatisticsBucket[]) {
  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    realized: Number(bucket.realizedPnlUsd) || 0,
    tradesCount: bucket.tradesCount,
    feesUsd: bucket.feesUsd,
  }));
}

export function maxAbsRealized(byAsset: readonly StatisticsAsset[]): number {
  return Math.max(...byAsset.map((item) => Math.abs(Number(item.realizedPnlUsd) || 0)), 1);
}

export function waterfallRows(summary: StatisticsSummary) {
  const rows = [
    { label: 'Валовая прибыль', value: Number(summary.grossProfitUsd) || 0 },
    { label: 'Валовый убыток', value: -(Number(summary.grossLossUsd) || 0) },
    { label: 'Реализованный PL', value: Number(summary.realizedPnlUsd) || 0 },
    { label: 'Доход', value: Number(summary.incomeUsd) || 0 },
    { label: 'Корректировки', value: Number(summary.adjustmentsUsd) || 0 },
    { label: 'Комиссии', value: -(Number(summary.feesUsd) || 0) },
    { label: 'Чистый PL', value: Number(summary.netPnlUsd) || 0, total: true },
  ];
  const maxAbs = Math.max(...rows.map((row) => Math.abs(row.value)), 1);
  return rows.map((row) => ({
    ...row,
    widthPct: Math.max(3, (Math.abs(row.value) / maxAbs) * 100),
  }));
}

export function assetShareWidth(value: string, maxAbs: number): number {
  const amount = Math.abs(Number(value) || 0);
  if (amount === 0) return 0;
  return Math.max(4, (amount / maxAbs) * 100);
}

export function dailySparkBars(values: readonly number[]): number[] {
  if (values.length === 0) return [4, 4, 4, 4];
  const slice = values.slice(-12);
  const min = Math.min(...slice);
  const max = Math.max(...slice);
  const span = max - min || 1;
  return slice.map((value) => Math.max(4, Math.round(6 + ((value - min) / span) * 18)));
}
