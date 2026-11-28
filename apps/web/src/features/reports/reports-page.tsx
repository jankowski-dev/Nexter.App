import { MonthlyPnlChart } from '@/components/charts/monthly-pnl-chart';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { LiveValue } from '@/components/ui/live-value';
import { fetchReports } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatCount, formatSignedUsd, formatUsd, pluralizeRu, pnlTone } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { useRuntimeSettings, useSettings } from '../settings/use-settings';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';

type PeriodPreset = '30d' | '90d' | '365d' | 'ytd' | 'all' | 'custom';

const presetLabels: Record<PeriodPreset, string> = {
  '30d': '30 дней',
  '90d': '90 дней',
  '365d': '12 месяцев',
  ytd: 'С начала года',
  all: 'Всё время',
  custom: 'Свой период',
};

function dateInTimeZone(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function shiftIsoDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('ru-RU', { month: 'short', year: '2-digit' }).format(
    new Date(`${month}-01T00:00:00.000Z`),
  );
}

function formatRatio(value: string | null): string {
  if (!value) return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
}

type MetricSurface = 'emerald' | 'sky' | 'amber' | 'violet' | 'rose';

function pnlSurface(value: string): MetricSurface {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return 'sky';
  return number > 0 ? 'emerald' : 'rose';
}

function Metric({
  label,
  value,
  hint,
  tone,
  surface,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  surface: MetricSurface;
}) {
  return (
    <Card className={`tone-surface tone-surface-${surface}`}>
      <CardTitle>{label}</CardTitle>
      <div
        className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${tone ?? 'text-zinc-900'}`}
      >
        <LiveValue value={value}>{value}</LiveValue>
      </div>
      {hint ? <CardDescription>{hint}</CardDescription> : null}
    </Card>
  );
}

export function ReportsPage({ embedded = false }: { embedded?: boolean }) {
  const runtime = useRuntimeSettings();
  const settings = useSettings();
  const timezone = settings.data?.timezone ?? 'Europe/Minsk';
  const [preset, setPreset] = useState<PeriodPreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const period = useMemo(() => {
    if (preset === 'custom') {
      return {
        from: customFrom || undefined,
        to: customTo || undefined,
      };
    }

    if (preset === 'all') return { from: undefined, to: undefined };

    const today = dateInTimeZone(timezone);
    if (preset === 'ytd') {
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    }

    const days = preset === '30d' ? 29 : preset === '90d' ? 89 : 364;
    return { from: shiftIsoDate(today, days), to: today };
  }, [customFrom, customTo, preset, timezone]);

  const invalidPeriod = Boolean(
    preset === 'custom' && customFrom && customTo && customFrom > customTo,
  );

  const reports = useQuery({
    queryKey: ['reports', period.from ?? null, period.to ?? null],
    queryFn: () => fetchReports(period.from, period.to),
    enabled: !invalidPeriod,
    refetchInterval: runtime.reportsPollSeconds * 1000,
  });

  const report = reports.data;
  const chartMonths = report?.monthly.slice(-12) ?? [];
  const monthly = chartMonths.slice(-6);
  const monthlyTotals = monthly.reduce(
    (totals, month) => ({
      pnl: totals.pnl.plus(month.realizedPnlUsd),
      fees: totals.fees.plus(month.feesUsd),
      gas: totals.gas.plus(month.gasUsd),
      net: totals.net.plus(month.netPnlUsd),
    }),
    {
      pnl: new Decimal(0),
      fees: new Decimal(0),
      gas: new Decimal(0),
      net: new Decimal(0),
    },
  );
  const monthlyPoints = chartMonths.map((month) => ({
    label: monthLabel(month.month),
    value: Number(month.realizedPnlUsd),
  }));

  return (
    <div className="space-y-6">
      {embedded ? null : (
        <PageHeader
          title="Статистика"
          subtitle="Статистика по портфелю, сделкам и издержкам. Налоги не рассчитываются."
        />
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Период статистики">
          {(Object.keys(presetLabels) as PeriodPreset[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setPreset(item)}
              className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                preset === item
                  ? 'bg-emerald-50 font-medium text-emerald-800 ring-1 ring-emerald-200'
                  : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
              aria-pressed={preset === item}
            >
              {presetLabels[item]}
            </button>
          ))}
        </div>

        {preset === 'custom' ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="block min-w-[180px] text-sm text-zinc-600">
              С
              <div className="mt-1">
                <DatePicker label="Начало периода" value={customFrom} onChange={setCustomFrom} />
              </div>
            </div>
            <div className="block min-w-[180px] text-sm text-zinc-600">
              По
              <div className="mt-1">
                <DatePicker label="Конец периода" value={customTo} onChange={setCustomTo} />
              </div>
            </div>
          </div>
        ) : null}

        {invalidPeriod ? (
          <p className="text-sm text-red-700">Дата начала не может быть позже даты конца.</p>
        ) : null}
      </div>

      {reports.isPending ? <LoadingRows rows={8} /> : null}

      {reports.isError ? (
        <ErrorState
          message={toRussianError(reports.error, 'Не удалось загрузить статистику за период')}
          onRetry={() => void reports.refetch()}
        />
      ) : null}

      {!reports.isPending && report ? (
        <>
          <Card>
            <CardTitle>Итоги за период</CardTitle>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <Metric
                label="Реализованный P&L"
                value={formatSignedUsd(report.summary.realizedPnlUsd)}
                tone={pnlTone(report.summary.realizedPnlUsd)}
                surface={pnlSurface(report.summary.realizedPnlUsd)}
                hint={`${formatCount(report.summary.tradesCount)} ${pluralizeRu(
                  report.summary.tradesCount,
                  'сделка',
                  'сделки',
                  'сделок',
                )} с реализацией`}
              />
              <Metric
                label="Валовая прибыль"
                value={formatUsd(report.summary.grossProfitUsd)}
                tone={pnlTone(report.summary.grossProfitUsd)}
                surface="emerald"
                hint={`${formatCount(report.summary.winningTrades)} ${pluralizeRu(
                  report.summary.winningTrades,
                  'прибыльная',
                  'прибыльные',
                  'прибыльных',
                )}`}
              />
              <Metric
                label="Валовый убыток"
                value={formatUsd(report.summary.grossLossUsd)}
                tone={Number(report.summary.grossLossUsd) > 0 ? 'text-red-700' : 'text-zinc-900'}
                surface={Number(report.summary.grossLossUsd) > 0 ? 'rose' : 'sky'}
                hint={`${formatCount(report.summary.losingTrades)} ${pluralizeRu(
                  report.summary.losingTrades,
                  'убыточная',
                  'убыточные',
                  'убыточных',
                )}`}
              />
              <Metric
                label="Профит-фактор"
                value={formatRatio(report.summary.profitFactor)}
                surface="sky"
                hint="Валовая прибыль / валовый убыток"
              />
              <Metric
                label="Чистые пополнения"
                value={formatUsd(report.summary.netDepositsUsd)}
                surface="violet"
                hint={`Пополнения ${formatUsd(
                  report.summary.depositsUsd,
                )} − выводы ${formatUsd(report.summary.withdrawalsUsd)}`}
              />
              <Metric
                label="Транзакции"
                value={formatCount(report.summary.transactionsCount)}
                surface="amber"
                hint="Все записи за период"
              />
            </div>
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardTitle>Реализованный P&L по месяцам</CardTitle>
              <div className="mt-4">
                <MonthlyPnlChart points={monthlyPoints} />
              </div>
            </Card>
            <Card>
              <CardTitle>Помесячная детализация</CardTitle>
              {monthly.length === 0 ? (
                <p className="mt-4 text-sm text-zinc-600">За выбранный период данных нет.</p>
              ) : (
                <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200">
                  <div className="max-h-[420px] overflow-auto">
                    <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
                      <thead className="sticky top-0 z-10 bg-zinc-50/95 text-[10px] uppercase tracking-wide text-zinc-500 backdrop-blur">
                        <tr>
                          <th className="border-b border-zinc-200 px-3 py-2.5 text-left font-medium">
                            Месяц
                          </th>
                          <th className="border-b border-zinc-200 px-3 py-2.5 text-right font-medium">
                            P&L
                          </th>
                          <th className="border-b border-zinc-200 px-3 py-2.5 text-right font-medium">
                            Сборы
                          </th>
                          <th className="border-b border-zinc-200 px-3 py-2.5 text-right font-medium">
                            Газ
                          </th>
                          <th className="border-b border-zinc-200 px-3 py-2.5 text-right font-medium">
                            Сальдо
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthly.map((month, index) => (
                          <tr
                            key={month.month}
                            className={`${
                              index % 2 === 0 ? 'bg-white' : 'bg-zinc-50/40'
                            } transition-colors hover:bg-emerald-50/30`}
                          >
                            <td className="border-b border-zinc-100 px-3 py-2.5 font-medium text-zinc-700">
                              {monthLabel(month.month)}
                            </td>
                            <td
                              className={`border-b border-zinc-100 px-3 py-2.5 text-right font-mono font-medium tabular-nums ${pnlTone(
                                month.realizedPnlUsd,
                              )}`}
                            >
                              {formatSignedUsd(month.realizedPnlUsd)}
                            </td>
                            <td className="border-b border-zinc-100 px-3 py-2.5 text-right font-mono tabular-nums text-zinc-600">
                              {formatUsd(month.feesUsd)}
                            </td>
                            <td className="border-b border-zinc-100 px-3 py-2.5 text-right font-mono tabular-nums text-zinc-600">
                              {formatUsd(month.gasUsd)}
                            </td>
                            <td
                              className={`border-b border-zinc-100 px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${pnlTone(
                                month.netPnlUsd,
                              )}`}
                            >
                              {formatSignedUsd(month.netPnlUsd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-zinc-50/80 text-sm">
                        <tr>
                          <td className="px-3 py-2.5 font-medium text-zinc-800">Итого</td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${pnlTone(
                              monthlyTotals.pnl.toFixed(2),
                            )}`}
                          >
                            {formatSignedUsd(monthlyTotals.pnl.toFixed(2))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-600">
                            {formatUsd(monthlyTotals.fees.toFixed(2))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-600">
                            {formatUsd(monthlyTotals.gas.toFixed(2))}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${pnlTone(
                              monthlyTotals.net.toFixed(2),
                            )}`}
                          >
                            {formatSignedUsd(monthlyTotals.net.toFixed(2))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
