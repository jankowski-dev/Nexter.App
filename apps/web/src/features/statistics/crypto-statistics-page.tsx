import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { TokenIcon } from '@/components/token-icon';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchCryptoStatistics } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatCount, formatRatio, formatSignedUsd, formatUsd, pluralizeRu } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import type { StatisticsComparison, StatisticsPreset, StatisticsSummary } from '@nexter/contracts';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useRuntimeSettings } from '../settings/use-settings';
import {
  StatisticsBarChart,
  StatisticsLineChart,
  type BarDatum,
  type LineDatum,
} from './crypto-statistics-charts';
import {
  assetShareWidth,
  barChartData,
  cumulativePnlChartData,
  dailySparkBars,
  emptyTradesText,
  equityChartData,
  formatAverageHolding,
  formatPercentPlain,
  formatPeriodRange,
  formatSignedDeltaUsd,
  formatSignedPercent,
  formatSignedPp,
  formatSignedRatioDelta,
  maxAbsRealized,
  statisticsBucketHint,
  statisticsPeriods,
  toneFromValue,
  waterfallRows,
} from './crypto-statistics-utils';

function DeltaChip({
  value,
  format,
  emptyLabel = 'весь период',
}: {
  value: string | number | null | undefined;
  format: (value: string) => string;
  emptyLabel?: string;
}) {
  if (value === null || value === undefined || value === '') {
    return <span className="cs-delta-chip flat">{emptyLabel}</span>;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return <span className="cs-delta-chip flat">{emptyLabel}</span>;
  }
  const tone = toneFromValue(number);
  const icon: OmIconName | null = number > 0 ? 'arrow-up' : number < 0 ? 'arrow-down' : null;
  return (
    <span className={`cs-delta-chip ${tone}`}>
      {icon ? <OmIcon name={icon} className="cs-icon-xs" /> : null}
      {format(String(number))}
    </span>
  );
}

function SparkBars({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) return null;
  const heights = dailySparkBars(values);
  return (
    <div className={`cs-kpi-spark ${positive ? 'pos' : 'neg'}`} aria-hidden="true">
      {heights.map((height, index) => (
        <span key={index} style={{ height: `${height}px` }} />
      ))}
    </div>
  );
}

function KpiCard({
  tone,
  icon,
  label,
  value,
  valueClass,
  delta,
  meta,
  footer,
  testId,
}: {
  tone: 'violet' | 'rose' | 'sky' | 'green';
  icon: OmIconName;
  label: string;
  value: string;
  valueClass?: string;
  delta?: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
  testId?: string;
}) {
  return (
    <article className={`cs-kpi cs-kpi--${tone}`} data-testid={testId}>
      <div className="cs-kpi-top">
        <div className="cs-kpi-label">
          <OmIcon name={icon} />
          {label}
        </div>
        {delta}
      </div>
      <div className={`cs-kpi-value ${valueClass ?? ''}`}>{value}</div>
      {meta ? <div className="cs-kpi-meta">{meta}</div> : null}
      {footer}
    </article>
  );
}

function Waterfall({ summary }: { summary: StatisticsSummary }) {
  const rows = waterfallRows(summary);
  return (
    <div className="cs-waterfall-list">
      {rows.map((row) => {
        const tone = toneFromValue(row.value);
        return (
          <div key={row.label} className={`cs-wf-row ${row.total ? 'total' : ''}`}>
            <strong>{row.label}</strong>
            <div className="cs-wf-track">
              <span
                className={tone === 'flat' ? 'neutral' : tone}
                style={{ width: `${row.widthPct}%` }}
              />
            </div>
            <span className={`cs-wf-value ${tone}`}>{formatSignedUsd(row.value.toFixed(2))}</span>
          </div>
        );
      })}
    </div>
  );
}

function QualityCard({ summary }: { summary: StatisticsSummary }) {
  const winRate = summary.winRatePct === null ? null : Number(summary.winRatePct);
  const win = Number.isFinite(winRate ?? NaN) ? Math.max(0, Math.min(100, winRate ?? 0)) : 0;
  const ringTone =
    winRate === null || !Number.isFinite(winRate) ? '#746e88' : win >= 50 ? '#0b9f6e' : '#e11d48';
  return (
    <div className="cs-quality-grid">
      <div
        className="cs-big-donut"
        style={
          {
            '--pct': `${win}%`,
            '--ring-tone': ringTone,
          } as CSSProperties
        }
      >
        <div>
          <b>
            {summary.winRatePct === null ? '—' : `${formatPercentPlain(summary.winRatePct, 0)}`}
          </b>
          <span>винрейт</span>
        </div>
      </div>
      <div className="cs-quality-list">
        <div className="cs-quality-item">
          <span>Профит-фактор</span>
          <b>{formatRatio(summary.profitFactor)}</b>
        </div>
        <div className="cs-quality-item">
          <span>Средняя прибыль</span>
          <b className="cs-pos">{formatUsd(summary.averageWinUsd)}</b>
        </div>
        <div className="cs-quality-item">
          <span>Средний убыток</span>
          <b className="cs-neg">{formatUsd(summary.averageLossUsd)}</b>
        </div>
        <div className="cs-quality-item">
          <span>Ожидание / сделка</span>
          <b className={toneFromValue(summary.expectancyUsd)}>
            {formatSignedUsd(summary.expectancyUsd)}
          </b>
        </div>
        <div className="cs-quality-item">
          <span>Среднее удержание</span>
          <b>{formatAverageHolding(summary.averageHoldingDays)}</b>
        </div>
        <div className="cs-quality-item">
          <span>Макс. просадка</span>
          <b className="cs-neg">{formatPercentPlain(summary.maxDrawdownPct, 1)}</b>
        </div>
      </div>
    </div>
  );
}

function RecordCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: OmIconName;
  label: string;
  value: string;
  sub: string;
  tone?: 'pos' | 'neg';
}) {
  return (
    <div className="cs-record-card">
      <span>
        <OmIcon name={icon} className="cs-icon-xs" />
        {label}
      </span>
      <b className={tone}>{value}</b>
      <small>{sub}</small>
    </div>
  );
}

function recordTone(value: string | null | undefined): 'pos' | 'neg' | undefined {
  const tone = toneFromValue(value);
  return tone === 'flat' ? undefined : tone;
}

function Records({
  summary,
  bestAsset,
  worstAsset,
}: {
  summary: StatisticsSummary;
  bestAsset: { symbol: string; realizedPnlUsd: string; proceedsUsd: string } | null;
  worstAsset: { symbol: string; realizedPnlUsd: string; proceedsUsd: string } | null;
}) {
  return (
    <div className="cs-records-grid">
      <RecordCard
        icon="trophy"
        label="Лучшая сделка"
        value={
          summary.bestTrade
            ? `${summary.bestTrade.symbol} ${formatSignedUsd(summary.bestTrade.realizedPnlUsd)}`
            : '—'
        }
        sub={
          summary.bestTrade?.returnPct
            ? `${formatSignedPercent(summary.bestTrade.returnPct)} к себестоимости`
            : 'за период'
        }
        tone={recordTone(summary.bestTrade?.realizedPnlUsd)}
      />
      <RecordCard
        icon="alert"
        label="Худшая сделка"
        value={
          summary.worstTrade
            ? `${summary.worstTrade.symbol} ${formatSignedUsd(summary.worstTrade.realizedPnlUsd)}`
            : '—'
        }
        sub={
          summary.worstTrade?.returnPct
            ? `${formatSignedPercent(summary.worstTrade.returnPct)} к себестоимости`
            : 'за период'
        }
        tone={recordTone(summary.worstTrade?.realizedPnlUsd)}
      />
      <RecordCard
        icon="trending"
        label="Лучший актив"
        value={bestAsset ? `${bestAsset.symbol} ${formatSignedUsd(bestAsset.realizedPnlUsd)}` : '—'}
        sub={bestAsset ? `${formatUsd(bestAsset.proceedsUsd)} оборот` : 'нет сделок'}
        tone={recordTone(bestAsset?.realizedPnlUsd)}
      />
      <RecordCard
        icon="trending"
        label="Худший актив"
        value={
          worstAsset ? `${worstAsset.symbol} ${formatSignedUsd(worstAsset.realizedPnlUsd)}` : '—'
        }
        sub={worstAsset ? `${formatUsd(worstAsset.proceedsUsd)} оборот` : 'нет сделок'}
        tone={recordTone(worstAsset?.realizedPnlUsd)}
      />
    </div>
  );
}

function formatSignedSummary(value: string): string {
  return formatSignedUsd(value);
}

export function CryptoStatisticsPage() {
  const runtime = useRuntimeSettings();
  const [preset, setPreset] = useState<StatisticsPreset>('all');
  const [equityMode, setEquityMode] = useState<'equity' | 'pnl'>('equity');
  const stats = useQuery({
    queryKey: ['crypto-statistics', preset],
    queryFn: () => fetchCryptoStatistics(preset),
    refetchInterval: runtime.reportsPollSeconds * 1000,
    staleTime: 30_000,
  });

  const barData = useMemo<BarDatum[]>(
    () => (stats.data ? (barChartData(stats.data.series.buckets) as BarDatum[]) : []),
    [stats.data],
  );
  const equityData = useMemo<LineDatum[]>(
    () => (stats.data ? equityChartData(stats.data.series.equity) : []),
    [stats.data],
  );
  const pnlData = useMemo<LineDatum[]>(
    () => (stats.data ? cumulativePnlChartData(stats.data.series.buckets) : []),
    [stats.data],
  );

  if (stats.isPending) {
    return <LoadingRows rows={8} />;
  }

  if (stats.isError || !stats.data) {
    return (
      <ErrorState
        message={toRussianError(stats.error, 'Не удалось загрузить статистику')}
        onRetry={() => void stats.refetch()}
      />
    );
  }

  const data = stats.data;
  const summary = data.summary;
  const comparison: StatisticsComparison | null = data.comparison;
  const deltaEmptyLabel = comparison ? 'нет базы' : 'весь период';
  const emptyText = emptyTradesText(preset);
  const rangeLabel =
    preset === 'all' && !data.period.from ? 'За всё время' : formatPeriodRange(data.period);
  const sortedByRealized = [...data.byAsset].sort(
    (left, right) => Number(right.realizedPnlUsd) - Number(left.realizedPnlUsd),
  );
  const bestAsset = sortedByRealized[0] ?? null;
  const worstAsset = sortedByRealized[sortedByRealized.length - 1] ?? null;
  const maxAbs = maxAbsRealized(data.byAsset);
  const assetTotals = {
    realized: summary.realizedPnlUsd,
    grossProfit: summary.grossProfitUsd,
    grossLoss: summary.grossLossUsd,
  };
  const chartData = equityMode === 'equity' ? equityData : pnlData;
  const chartLabel = equityMode === 'equity' ? 'Капитал портфеля' : 'Накопленный реализованный PL';
  const chartSubtitle =
    equityMode === 'equity'
      ? `${statisticsPeriods.find((item) => item.value === preset)?.label ?? ''} · ${rangeLabel}`
      : `Сумма реализованного PL по периодам · ${rangeLabel}`;
  const realizedTone = toneFromValue(summary.realizedPnlUsd);
  const netTone = toneFromValue(summary.netPnlUsd);
  const pfTone =
    summary.profitFactor === null ? 'violet' : Number(summary.profitFactor) >= 1 ? 'green' : 'rose';
  const winRateTone =
    summary.winRatePct !== null && Number(summary.winRatePct) >= 50 ? 'green' : 'sky';
  const detailEmpty = data.series.buckets.length === 0 || summary.transactionsCount === 0;
  const hasEquity = data.series.equity.length > 0;
  const barEmpty = summary.tradesCount === 0;

  return (
    <div className="cs-page" data-testid="crypto-statistics" aria-busy={stats.isFetching}>
      <div className="cs-period-bar">
        <div className="cs-period-pills" role="group" aria-label="Период статистики">
          {statisticsPeriods.map((period) => (
            <button
              key={period.value}
              type="button"
              className={preset === period.value ? 'active' : undefined}
              aria-pressed={preset === period.value}
              data-testid={`statistics-period-${period.value}`}
              onClick={() => setPreset(period.value)}
            >
              {period.label}
            </button>
          ))}
        </div>
        <div className="cs-range">
          <OmIcon name="calendar" className="cs-icon-sm" />
          <span>{rangeLabel}</span>
        </div>
        <div className="cs-compare-note">
          <OmIcon name={data.comparison ? 'refresh' : 'info'} className="cs-icon-xs" />
          <span>
            {data.comparison
              ? 'Сравнение с предыдущим периодом'
              : 'Весь период · сравнение недоступно'}
          </span>
        </div>
      </div>

      <div className="cs-kpi-grid">
        <KpiCard
          tone={realizedTone === 'neg' ? 'rose' : 'green'}
          icon="calculator"
          label="Реализованный PL"
          value={formatSignedSummary(summary.realizedPnlUsd)}
          valueClass={realizedTone}
          testId="statistics-kpi-realized"
          delta={
            <DeltaChip
              value={comparison?.realizedPnlDeltaUsd}
              format={formatSignedDeltaUsd}
              emptyLabel={deltaEmptyLabel}
            />
          }
          meta={
            <>
              <b>
                {formatCount(summary.tradesCount)}{' '}
                {pluralizeRu(summary.tradesCount, 'сделка', 'сделки', 'сделок')}
              </b>
              <span>·</span>
              <span>
                {formatCount(summary.winningTrades)}{' '}
                {pluralizeRu(summary.winningTrades, 'прибыльная', 'прибыльные', 'прибыльных')} /{' '}
                {formatCount(summary.losingTrades)}{' '}
                {pluralizeRu(summary.losingTrades, 'убыточная', 'убыточные', 'убыточных')}
              </span>
            </>
          }
          footer={
            <SparkBars
              values={data.series.buckets.map((bucket) => Number(bucket.realizedPnlUsd))}
              positive={realizedTone !== 'neg'}
            />
          }
        />
        <KpiCard
          tone="violet"
          icon="coins"
          label="Чистый PL"
          value={formatSignedSummary(summary.netPnlUsd)}
          valueClass={netTone}
          testId="statistics-kpi-net"
          delta={
            <DeltaChip
              value={comparison?.netPnlDeltaUsd}
              format={formatSignedDeltaUsd}
              emptyLabel={deltaEmptyLabel}
            />
          }
          meta={
            <>
              <span>
                Доход <b>{formatSignedUsd(summary.incomeUsd)}</b>
              </span>
              <span>·</span>
              <span>
                Корректировки <b>{formatSignedUsd(summary.adjustmentsUsd)}</b>
              </span>
            </>
          }
          footer={
            <SparkBars
              values={data.series.buckets.map((bucket) => Number(bucket.netPnlUsd))}
              positive={netTone !== 'neg'}
            />
          }
        />
        <KpiCard
          tone={winRateTone}
          icon="target"
          label="Винрейт"
          value={formatPercentPlain(summary.winRatePct, 1)}
          testId="statistics-kpi-winrate"
          delta={
            <DeltaChip
              value={comparison?.winRateDeltaPp}
              format={formatSignedPp}
              emptyLabel={deltaEmptyLabel}
            />
          }
          meta={
            <>
              <span>
                <b>{formatCount(summary.winningTrades)}</b>{' '}
                {pluralizeRu(summary.winningTrades, 'прибыльная', 'прибыльные', 'прибыльных')}
              </span>
              <span>·</span>
              <span>
                <b>{formatCount(summary.losingTrades)}</b>{' '}
                {pluralizeRu(summary.losingTrades, 'убыточная', 'убыточные', 'убыточных')}
              </span>
            </>
          }
          footer={
            <div className="cs-kpi-meta cs-kpi-meta--footer">
              <span>
                Средняя прибыль <b className="cs-pos">{formatUsd(summary.averageWinUsd)}</b>
              </span>
              <span>·</span>
              <span>
                убыток <b className="cs-neg">{formatUsd(summary.averageLossUsd)}</b>
              </span>
            </div>
          }
        />
        <KpiCard
          tone={pfTone}
          icon="activity"
          label="Профит-фактор"
          value={formatRatio(summary.profitFactor)}
          testId="statistics-kpi-profit-factor"
          delta={
            <DeltaChip
              value={comparison?.profitFactorDelta}
              format={formatSignedRatioDelta}
              emptyLabel={deltaEmptyLabel}
            />
          }
          meta={
            <span>
              Валовая прибыль <b className="cs-pos">{formatUsd(summary.grossProfitUsd)}</b>
            </span>
          }
          footer={
            <div className="cs-kpi-meta cs-kpi-meta--footer">
              <span>
                Валовый убыток <b className="cs-neg">{formatUsd(summary.grossLossUsd)}</b>
              </span>
            </div>
          }
        />
      </div>

      <div className="cs-strip">
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="list" className="cs-icon-xs" />
            Сделок
          </div>
          <div className="cs-strip-value">{formatCount(summary.tradesCount)}</div>
          <div className="cs-strip-sub">
            {summary.winningTrades}W / {summary.losingTrades}L
          </div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="coins" className="cs-icon-xs" />
            Оборот
          </div>
          <div className="cs-strip-value">{formatUsd(summary.volumeUsd)}</div>
          <div className="cs-strip-sub">продажи за период</div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="dollar" className="cs-icon-xs" />
            Комиссии
          </div>
          <div className="cs-strip-value">{formatUsd(summary.feesUsd)}</div>
          <div className="cs-strip-sub">за период</div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="fuel" className="cs-icon-xs" />
            Газ
          </div>
          <div className="cs-strip-value">{formatUsd(summary.gasUsd)}</div>
          <div className="cs-strip-sub">сеть</div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="deposit" className="cs-icon-xs" />
            Чистые пополнения
          </div>
          <div className={`cs-strip-value ${toneFromValue(summary.netDepositsUsd)}`}>
            {formatSignedUsd(summary.netDepositsUsd)}
          </div>
          <div className="cs-strip-sub">
            +{formatUsd(summary.depositsUsd)} / −{formatUsd(summary.withdrawalsUsd)}
          </div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="arrow-up" className="cs-icon-xs" />
            Средняя прибыль
          </div>
          <div className="cs-strip-value cs-pos">{formatUsd(summary.averageWinUsd)}</div>
          <div className="cs-strip-sub">на прибыльную сделку</div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="arrow-down" className="cs-icon-xs" />
            Средний убыток
          </div>
          <div className="cs-strip-value cs-neg">{formatUsd(summary.averageLossUsd)}</div>
          <div className="cs-strip-sub">на убыточную сделку</div>
        </div>
        <div className="cs-strip-cell">
          <div className="cs-strip-label">
            <OmIcon name="trending" className="cs-icon-xs" />
            Макс. просадка
          </div>
          <div className="cs-strip-value cs-neg">
            {formatPercentPlain(summary.maxDrawdownPct, 1)}
          </div>
          <div
            className="cs-strip-sub"
            title="Рассчитывается по кривой капитала; пополнения и выводы не исключаются"
          >
            от пика капитала
          </div>
        </div>
      </div>

      <div className="cs-row">
        <article className="cs-card">
          <div className="cs-card-head">
            <div className="cs-card-title">
              <span className="cs-icon-tile violet">
                <OmIcon name="line-chart" />
              </span>
              <div>
                <h2>{chartLabel}</h2>
                <small>{chartSubtitle}</small>
              </div>
            </div>
            <div className="cs-seg" role="group" aria-label="Режим графика капитала">
              <button
                type="button"
                className={equityMode === 'equity' ? 'active' : undefined}
                aria-pressed={equityMode === 'equity'}
                onClick={() => setEquityMode('equity')}
              >
                Капитал
              </button>
              <button
                type="button"
                className={equityMode === 'pnl' ? 'active' : undefined}
                aria-pressed={equityMode === 'pnl'}
                onClick={() => setEquityMode('pnl')}
              >
                Накопленный PL
              </button>
            </div>
          </div>
          <StatisticsLineChart
            data={chartData}
            mode={equityMode}
            emptyText={
              hasEquity
                ? 'Нет данных для графика'
                : 'Снимков капитала пока нет — данные появятся после первого снимка'
            }
          />
          <div className="cs-chart-legend">
            <span>
              <i style={{ background: '#6553f0' }} />
              {equityMode === 'equity' ? 'Капитал, $' : 'Накопленный PL, $'}
            </span>
            <span className="cs-chart-legend-note">
              Макс. просадка: {formatPercentPlain(summary.maxDrawdownPct, 1)}
            </span>
          </div>
        </article>

        <article className="cs-card">
          <div className="cs-card-head">
            <div className="cs-card-title">
              <span className="cs-icon-tile violet">
                <OmIcon name="coins" />
              </span>
              <div>
                <h2>Структура результата</h2>
                <small>От валовой прибыли к чистому PL</small>
              </div>
            </div>
          </div>
          <Waterfall summary={summary} />
          <div className="cs-note">
            <OmIcon name="info" className="cs-icon-xs" />
            Чистый PL = реализованный PL + доход + корректировки − комиссии. Газ учитывается
            отдельно.
          </div>
        </article>
      </div>

      <div className="cs-row">
        <article className="cs-card">
          <div className="cs-card-head">
            <div className="cs-card-title">
              <span className="cs-icon-tile rose">
                <OmIcon name="activity" />
              </span>
              <div>
                <h2>Реализованный PL по периодам</h2>
                <small>{statisticsBucketHint(preset)}</small>
              </div>
            </div>
          </div>
          <StatisticsBarChart data={barEmpty ? [] : barData} emptyText={emptyText} />
        </article>

        <article className="cs-card">
          <div className="cs-card-head">
            <div className="cs-card-title">
              <span className="cs-icon-tile sky">
                <OmIcon name="target" />
              </span>
              <div>
                <h2>Качество сделок</h2>
                <small>Винрейт, прибыль и убыток на сделку</small>
              </div>
            </div>
          </div>
          <QualityCard summary={summary} />
          <div style={{ marginTop: 12 }}>
            <Records
              summary={summary}
              bestAsset={
                bestAsset
                  ? {
                      symbol: bestAsset.asset.symbol,
                      realizedPnlUsd: bestAsset.realizedPnlUsd,
                      proceedsUsd: bestAsset.proceedsUsd,
                    }
                  : null
              }
              worstAsset={
                worstAsset
                  ? {
                      symbol: worstAsset.asset.symbol,
                      realizedPnlUsd: worstAsset.realizedPnlUsd,
                      proceedsUsd: worstAsset.proceedsUsd,
                    }
                  : null
              }
            />
          </div>
        </article>
      </div>

      <article className="cs-card cs-card--spaced">
        <div className="cs-card-head">
          <div className="cs-card-title">
            <span className="cs-icon-tile violet">
              <OmIcon name="pie" />
            </span>
            <div>
              <h2>Эффективность по активам</h2>
              <small>Реализованный результат, валовые показатели и оборот</small>
            </div>
          </div>
          <span className="cs-chip gray">
            {statisticsPeriods.find((item) => item.value === preset)?.label ?? '—'}
          </span>
        </div>
        <div className="cs-table-wrap">
          <table className="cs-table">
            <caption className="sr-only">Эффективность по активам за период</caption>
            <thead>
              <tr>
                <th scope="col">Токен</th>
                <th scope="col">Реализованный PL</th>
                <th scope="col">Валовая прибыль</th>
                <th scope="col">Валовый убыток</th>
                <th scope="col">PF</th>
                <th scope="col">Сделки (W/L)</th>
                <th scope="col">Винрейт</th>
                <th scope="col">Оборот</th>
                <th scope="col">Доля PL</th>
              </tr>
            </thead>
            <tbody>
              {data.byAsset.length === 0 ? (
                <tr>
                  <td colSpan={9} className="cs-empty-cell">
                    {emptyText}
                  </td>
                </tr>
              ) : (
                data.byAsset.map((item) => {
                  const assetTone = toneFromValue(item.realizedPnlUsd);
                  const assetToneClass =
                    assetTone === 'flat' ? 'neutral' : assetTone === 'neg' ? 'neg' : 'pos';
                  const trades = item.winningTrades + item.losingTrades;
                  return (
                    <tr key={item.asset.id}>
                      <td>
                        <div className="cs-asset-cell">
                          <TokenIcon
                            logoUrl={item.asset.logoUrl}
                            symbol={item.asset.symbol}
                            className="cs-token"
                          />
                          <div>
                            <b>{item.asset.symbol}</b>
                            <small>{item.asset.name}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cs-asset-pl">
                          <span className={assetTone}>{formatSignedUsd(item.realizedPnlUsd)}</span>
                          <div className="cs-asset-pl-bar">
                            <span
                              className={assetToneClass}
                              style={{ width: `${assetShareWidth(item.realizedPnlUsd, maxAbs)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="cs-pos">{formatUsd(item.grossProfitUsd)}</td>
                      <td className="cs-neg">{formatUsd(item.grossLossUsd)}</td>
                      <td>{formatRatio(item.profitFactor)}</td>
                      <td>
                        {formatCount(trades)}{' '}
                        <span className="cs-muted">
                          ({item.winningTrades}W/{item.losingTrades}L)
                        </span>
                      </td>
                      <td>{formatPercentPlain(item.winRatePct, 0)}</td>
                      <td>{formatUsd(item.proceedsUsd)}</td>
                      <td>
                        <span className={`cs-share-pill ${assetToneClass}`}>
                          {Number(item.sharePct).toLocaleString('ru-RU', {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          })}
                          %
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {data.byAsset.length > 0 ? (
              <tfoot>
                <tr>
                  <td>
                    <div className="cs-asset-cell">
                      <span className="cs-total-mark">Σ</span>
                      <div>
                        <b>Итого</b>
                        <small>
                          {data.byAsset.length}{' '}
                          {pluralizeRu(data.byAsset.length, 'актив', 'актива', 'активов')}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td className={toneFromValue(assetTotals.realized)}>
                    {formatSignedUsd(assetTotals.realized)}
                  </td>
                  <td className="cs-pos">{formatUsd(assetTotals.grossProfit)}</td>
                  <td className="cs-neg">{formatUsd(assetTotals.grossLoss)}</td>
                  <td>{formatRatio(summary.profitFactor)}</td>
                  <td>
                    {formatCount(summary.tradesCount)}{' '}
                    <span className="cs-muted">
                      ({summary.winningTrades}W/{summary.losingTrades}L)
                    </span>
                  </td>
                  <td>{formatPercentPlain(summary.winRatePct, 0)}</td>
                  <td>{formatUsd(summary.volumeUsd)}</td>
                  <td>
                    <span className="cs-share-pill neutral">100%</span>
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </article>

      <article className="cs-card cs-card--spaced">
        <div className="cs-card-head">
          <div className="cs-card-title">
            <span className="cs-icon-tile sky">
              <OmIcon name="list" />
            </span>
            <div>
              <h2>Детализация по периодам</h2>
              <small>{statisticsBucketHint(preset)} · PL, издержки и движение средств</small>
            </div>
          </div>
        </div>
        <div className="cs-table-wrap">
          <table className="cs-table">
            <caption className="sr-only">Детализация по периодам</caption>
            <thead>
              <tr>
                <th scope="col">Период</th>
                <th scope="col">PL</th>
                <th scope="col">Комиссии</th>
                <th scope="col">Газ</th>
                <th scope="col">Пополнения</th>
                <th scope="col">Выводы</th>
                <th scope="col">Сальдо</th>
                <th scope="col">Сделок</th>
              </tr>
            </thead>
            <tbody>
              {detailEmpty ? (
                <tr>
                  <td colSpan={8} className="cs-empty-cell">
                    {emptyText}
                  </td>
                </tr>
              ) : (
                data.series.buckets.map((bucket) => (
                  <tr key={bucket.key}>
                    <td>{bucket.label}</td>
                    <td className={toneFromValue(bucket.realizedPnlUsd)}>
                      {formatSignedUsd(bucket.realizedPnlUsd)}
                    </td>
                    <td>{formatUsd(bucket.feesUsd)}</td>
                    <td>{formatUsd(bucket.gasUsd)}</td>
                    <td>{Number(bucket.depositsUsd) > 0 ? formatUsd(bucket.depositsUsd) : '—'}</td>
                    <td>
                      {Number(bucket.withdrawalsUsd) > 0 ? formatUsd(bucket.withdrawalsUsd) : '—'}
                    </td>
                    <td className={`cs-strong ${toneFromValue(bucket.netPnlUsd)}`}>
                      {formatSignedUsd(bucket.netPnlUsd)}
                    </td>
                    <td>{formatCount(bucket.tradesCount)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <td>Итого</td>
                <td className={toneFromValue(summary.realizedPnlUsd)}>
                  {formatSignedUsd(summary.realizedPnlUsd)}
                </td>
                <td>{formatUsd(summary.feesUsd)}</td>
                <td>{formatUsd(summary.gasUsd)}</td>
                <td>{formatUsd(summary.depositsUsd)}</td>
                <td>{formatUsd(summary.withdrawalsUsd)}</td>
                <td className={toneFromValue(summary.netPnlUsd)}>
                  {formatSignedUsd(summary.netPnlUsd)}
                </td>
                <td>{formatCount(summary.tradesCount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </article>

      <div className="cs-note cs-note--bottom">
        <OmIcon name="info" className="cs-icon-xs" />
        Налоги не рассчитываются. Статистика построена по FIFO-списаниям, комиссиям и сетевым
        сборам; данные обновляются автоматически.
      </div>
    </div>
  );
}
