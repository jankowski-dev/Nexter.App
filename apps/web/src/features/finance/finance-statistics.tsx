import { FilterTabs } from '@/components/ui/filter-tabs';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchFinanceStatistics } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { pluralizeRu } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
import type {
  FinanceCategory,
  FinanceStatisticsBucket,
  FinanceStatisticsPreset,
} from '@nexter/contracts';
import { FinanceIcon, type FinanceIconName } from './finance-icons';
import {
  FinanceCardHead,
  FinanceCategoryList,
  FinanceDeltaChip,
  FinanceInfoLine,
} from './finance-ui';
import {
  buildExpenseBreakdown,
  categoryHexFor,
  financeMoney,
  formatCompactBase,
  formatFinanceBucketLabel,
  formatFinanceRangeLabel,
  formatSignedBase,
  formatSignedPercent,
  savingsPercent,
  todayIso,
} from './finance-view-model';

const PERIODS: ReadonlyArray<{ value: FinanceStatisticsPreset; label: string }> = [
  { value: 'day', label: 'Сегодня' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
  { value: 'ytd', label: 'Текущий год' },
  { value: 'year', label: 'Последний год' },
  { value: 'all', label: 'Всё время' },
];

const COMPARISON_LABEL: Record<FinanceStatisticsPreset, string | null> = {
  day: 'ко вчерашнему дню',
  week: 'к прошлой неделе',
  month: 'к прошлому месяцу',
  ytd: 'к тому же периоду прошлого года',
  year: 'к предыдущим 365 дням',
  all: null,
};

function formatSignedPp(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  return `${sign}${formatted} п.п.`;
}

function deltaNumber(current: string, previous: string | undefined): number | null {
  if (previous === undefined) return null;
  return new Decimal(current).minus(previous).toNumber();
}

function StatsChart({
  buckets,
  preset,
  bucketKind,
  signal = false,
}: {
  buckets: FinanceStatisticsBucket[];
  preset: FinanceStatisticsPreset;
  bucketKind: 'day' | 'month';
  signal?: boolean;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const W = 820;
  const H = 270;
  const pad = { l: 56, r: 14, t: 18, b: 38 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const baseY = pad.t + plotH;
  const maxData = Math.max(
    1,
    ...buckets.flatMap((bucket) => [Number(bucket.incomeBase), Number(bucket.expenseBase)]),
  );
  const niceSteps = [
    25, 50, 100, 200, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 25000, 50000,
  ];
  const step = niceSteps.find((candidate) => candidate * 4 >= maxData) ?? Math.ceil(maxData / 4);
  const maxValue = step * 4;
  const y = (value: number) => pad.t + ((maxValue - value) / maxValue) * plotH;
  const slot = plotW / Math.max(buckets.length, 1);
  const barW = Math.min(26, Math.max(8, slot * 0.22));
  const gap = 6;
  const ticks = [0, step, step * 2, step * 3, step * 4];
  const hoveredBucket = hovered !== null ? buckets[hovered] : null;
  const hoveredCenter = hovered !== null ? pad.l + slot * (hovered + 0.5) : 0;

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Доходы и расходы по периодам">
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? 'var(--fw-chart-line)' : 'var(--fw-chart-grid)'}
              strokeDasharray={tick === 0 ? undefined : '3 5'}
              strokeWidth="1"
            />
            <text
              x={pad.l - 10}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize="11.5"
              fill="var(--fw-chart-axis)"
            >
              {tick === 0 ? '0' : formatCompactBase(tick)}
            </text>
          </g>
        ))}
        {buckets.map((bucket, index) => {
          const center = pad.l + slot * (index + 0.5);
          const income = Number(bucket.incomeBase);
          const expense = Number(bucket.expenseBase);
          const incomeH = Math.max(income > 0 ? 2 : 0, baseY - y(income));
          const expenseH = Math.max(expense > 0 ? 2 : 0, baseY - y(expense));
          const label = formatFinanceBucketLabel(bucket, preset, bucketKind);
          return (
            <g key={bucket.key}>
              <rect
                className="sf-bar-inc"
                x={center - gap / 2 - barW}
                y={y(income)}
                width={barW}
                height={incomeH}
                rx="4"
                fill={signal ? '#1f4fff' : '#0b9f6e'}
                opacity={hovered === null || hovered === index ? 1 : 0.55}
              />
              <rect
                className="sf-bar-exp"
                x={center + gap / 2}
                y={y(expense)}
                width={barW}
                height={expenseH}
                rx="4"
                fill={signal ? '#e14b63' : '#e11d48'}
                opacity={hovered === null || hovered === index ? 1 : 0.55}
              />
              <text
                x={center}
                y={H - 12}
                textAnchor="middle"
                fontSize="11.5"
                fill="var(--fw-chart-axis)"
              >
                {label}
              </text>
              <rect
                x={center - slot / 2}
                y={pad.t}
                width={slot}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHovered(index)}
                onMouseMove={() => setHovered(index)}
                onMouseLeave={() => setHovered((current) => (current === index ? null : current))}
              >
                <title>
                  {`${label}: доходы ${financeMoney(bucket.incomeBase, 'BYN')}, расходы ${financeMoney(bucket.expenseBase, 'BYN')}`}
                </title>
              </rect>
            </g>
          );
        })}
      </svg>
      {hoveredBucket ? (
        <div
          className="chart-tooltip show"
          data-testid="finance-stats-tooltip"
          style={{
            left: `${(hoveredCenter / W) * 100}%`,
            top: '12px',
            transform: 'translate(-50%, 0)',
          }}
        >
          <b>{formatFinanceBucketLabel(hoveredBucket, preset, bucketKind, true)}</b>
          <div>
            <span>Доходы</span>
            <span className="mono pos">{financeMoney(hoveredBucket.incomeBase, 'BYN')}</span>
          </div>
          <div>
            <span>Расходы</span>
            <span className="mono neg">{financeMoney(hoveredBucket.expenseBase, 'BYN')}</span>
          </div>
          <div>
            <span>Сальдо</span>
            <span className={`mono ${Number(hoveredBucket.netBase) >= 0 ? 'pos' : 'neg'}`}>
              {formatSignedBase(hoveredBucket.netBase)}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function FinanceStatistics({ categories }: { categories: FinanceCategory[] }) {
  const signal = useSignalDesign();
  const [preset, setPreset] = useState<FinanceStatisticsPreset>('month');
  const [anchor] = useState(todayIso);
  const stats = useQuery({
    queryKey: ['finance-statistics', preset, anchor],
    queryFn: () => fetchFinanceStatistics({ preset, anchor }),
  });

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  if (stats.isPending) return <LoadingRows rows={8} />;
  if (stats.isError) {
    return (
      <ErrorState
        message={toRussianError(stats.error, 'Не удалось загрузить статистику финансов')}
        onRetry={() => void stats.refetch()}
      />
    );
  }

  const data = stats.data;
  const totals = data.totals;
  const previous = data.previous;
  const incomeDelta = previous ? deltaNumber(totals.incomeBase, previous.incomeBase) : null;
  const expenseDelta = previous ? deltaNumber(totals.expenseBase, previous.expenseBase) : null;
  const netDelta = previous ? deltaNumber(totals.netBase, previous.netBase) : null;
  const savings = savingsPercent(totals.incomeBase, totals.netBase);
  const previousSavings = previous ? savingsPercent(previous.incomeBase, previous.netBase) : null;
  const savingsDelta =
    savings !== null && previousSavings !== null ? savings - previousSavings : null;
  const breakdown = buildExpenseBreakdown(data.expenseCategories, categories, 6);
  const rangeLabel = formatFinanceRangeLabel(data);
  const comparisonLabel = COMPARISON_LABEL[preset];
  const operationsCount = totals.incomeCount + totals.expenseCount;
  const sources = data.incomeCategories.map((item, index) => {
    const category = item.categoryId ? categoryById.get(item.categoryId) : undefined;
    return {
      ...item,
      hex: categoryHexFor(category, item.name, index),
      percent:
        Number(totals.incomeBase) > 0
          ? (Number(item.amountBase) / Number(totals.incomeBase)) * 100
          : 0,
    };
  });

  const metricCells: Array<{
    label: string;
    value: string;
    sub: string;
    icon: FinanceIconName;
  }> = [
    {
      label: 'Средний доход в день',
      value: financeMoney(data.metrics.avgIncomePerDay, 'BYN'),
      sub: `${data.metrics.days} ${pluralizeRu(data.metrics.days, 'день', 'дня', 'дней')} периода`,
      icon: 'arrowDown',
    },
    {
      label: 'Средний расход в день',
      value: financeMoney(data.metrics.avgExpensePerDay, 'BYN'),
      sub: `${data.metrics.days} ${pluralizeRu(data.metrics.days, 'день', 'дня', 'дней')} периода`,
      icon: 'arrowUp',
    },
    {
      label: 'Операций',
      value: String(operationsCount),
      sub: `${data.metrics.activeDays} ${pluralizeRu(data.metrics.activeDays, 'день', 'дня', 'дней')} с движением`,
      icon: 'list',
    },
    {
      label: 'Крупнейшая трата',
      value:
        Number(data.metrics.largestExpenseBase) > 0
          ? financeMoney(data.metrics.largestExpenseBase, 'BYN')
          : '—',
      sub: 'за период',
      icon: 'alert',
    },
    {
      label: 'Крупнейший доход',
      value:
        Number(data.metrics.largestIncomeBase) > 0
          ? financeMoney(data.metrics.largestIncomeBase, 'BYN')
          : '—',
      sub: 'за период',
      icon: 'trend',
    },
    {
      label: 'Категорий',
      value: String(data.metrics.categoriesCount),
      sub: 'расходов и доходов',
      icon: 'folder',
    },
    {
      label: 'Погашено кредита',
      value:
        Number(data.metrics.creditRepaidBase) > 0
          ? financeMoney(data.metrics.creditRepaidBase, 'BYN')
          : '—',
      sub: 'в расходах периода',
      icon: 'credit',
    },
    {
      label: 'Средний чек',
      value:
        Number(data.metrics.averageExpenseBase) > 0
          ? financeMoney(data.metrics.averageExpenseBase, 'BYN')
          : '—',
      sub: 'на расходную операцию',
      icon: 'cart',
    },
  ];

  return (
    <div className={signal ? 'stack sf-stats' : 'stack'}>
      <div className={signal ? 'stats-period-bar sf-period-bar' : 'stats-period-bar'}>
        <FilterTabs
          value={preset}
          onChange={setPreset}
          ariaLabel="Период статистики"
          options={PERIODS.map((period) => ({
            value: period.value,
            label: period.label,
            icon: <FinanceIcon name="calendar" className="h-4 w-4" />,
            testId: `finance-stats-period-${period.value}`,
          }))}
        />
        <div className="stats-range">
          <FinanceIcon name="calendar" className="h-4 w-4" /> {rangeLabel}
        </div>
        <div className="stats-compare">
          <FinanceIcon name={comparisonLabel ? 'refresh' : 'info'} className="h-3.5 w-3.5" />
          {comparisonLabel ? `Сравнение ${comparisonLabel}` : 'Весь период · сравнение недоступно'}
        </div>
      </div>

      <div className={signal ? 'kpi-grid sf-grid-4' : 'kpi-grid'}>
        <article className="card kpi-card green">
          <div className="kpi-head">
            <span className="kpi-label">
              <FinanceIcon name="arrowDown" className="h-4 w-4" /> Доходы
            </span>
            <FinanceDeltaChip delta={incomeDelta} />
          </div>
          <div className="kpi-value pos">{financeMoney(totals.incomeBase, 'BYN')}</div>
          <div className="kpi-meta">
            <span>
              {totals.incomeCount}{' '}
              {pluralizeRu(totals.incomeCount, 'поступление', 'поступления', 'поступлений')}
            </span>
            <span>·</span>
            <span>
              {data.incomeCategories.length}{' '}
              {pluralizeRu(data.incomeCategories.length, 'источник', 'источника', 'источников')}
            </span>
          </div>
        </article>
        <article className="card kpi-card rose">
          <div className="kpi-head">
            <span className="kpi-label">
              <FinanceIcon name="arrowUp" className="h-4 w-4" /> Расходы
            </span>
            <FinanceDeltaChip delta={expenseDelta} inverse />
          </div>
          <div className="kpi-value neg">{financeMoney(totals.expenseBase, 'BYN')}</div>
          <div className="kpi-meta">
            <span>
              {totals.expenseCount}{' '}
              {pluralizeRu(totals.expenseCount, 'операция', 'операции', 'операций')}
            </span>
            <span>·</span>
            <span>{data.expenseCategories.length} категорий</span>
          </div>
        </article>
        <article className="card kpi-card violet">
          <div className="kpi-head">
            <span className="kpi-label">
              <FinanceIcon name="wallet" className="h-4 w-4" /> Чистый поток
            </span>
            <FinanceDeltaChip delta={netDelta} />
          </div>
          <div className={`kpi-value ${Number(totals.netBase) >= 0 ? 'pos' : 'neg'}`}>
            {formatSignedBase(totals.netBase)}
          </div>
          <div className="kpi-meta">Доходы минус расходы</div>
        </article>
        <article className="card kpi-card sky">
          <div className="kpi-head">
            <span className="kpi-label">
              <FinanceIcon name="target" className="h-4 w-4" /> Норма сбережений
            </span>
            <FinanceDeltaChip
              delta={savingsDelta}
              formatter={formatSignedPp}
              flatLabel={data.previous ? 'нет данных' : 'весь период'}
            />
          </div>
          <div className="kpi-value">{savings === null ? '—' : formatSignedPercent(savings)}</div>
          <div className="kpi-meta">Доля дохода, оставшаяся в периоде</div>
        </article>
      </div>

      <div className={signal ? 'metrics-strip sf-grid-4 sf-metrics-grid' : 'metrics-strip'}>
        {metricCells.map((cell) => (
          <div className="metric-cell" key={cell.label}>
            <div className="metric-label">
              <FinanceIcon name={cell.icon} className="h-3 w-3" /> {cell.label}
            </div>
            <div className="metric-value">{cell.value}</div>
            <div className="metric-sub">{cell.sub}</div>
          </div>
        ))}
      </div>

      <div className="stats-grid">
        <article className="card stats-card">
          <FinanceCardHead
            icon="chart"
            title="Доходы и расходы"
            subtitle={`${rangeLabel} · ${data.bucketKind === 'month' ? 'по месяцам' : preset === 'month' ? 'по неделям месяца' : 'по дням'}`}
          />
          <StatsChart
            buckets={data.buckets}
            preset={preset}
            bucketKind={data.bucketKind}
            signal={signal}
          />
          <div className="chart-legend">
            <span>
              <i style={{ background: signal ? 'var(--sf-income, #1f4fff)' : '#0b9f6e' }} /> Доходы
            </span>
            <span>
              <i style={{ background: signal ? 'var(--sf-expense, #e14b63)' : '#e11d48' }} />{' '}
              Расходы
            </span>
            <span style={{ marginLeft: 'auto' }}>
              {comparisonLabel
                ? `Сравнение ${comparisonLabel}`
                : 'Все операции в базовой валюте BYN'}
            </span>
          </div>
        </article>

        <article className="card stats-card">
          <FinanceCardHead
            tone="rose"
            icon="folder"
            title="Структура расходов"
            subtitle={rangeLabel}
          />
          <FinanceCategoryList
            items={breakdown}
            emptyText="За период расходов нет"
            variant={signal ? 'signal' : 'default'}
          />
        </article>
      </div>

      <div className="stats-tables-grid">
        <article className="card stats-card">
          <FinanceCardHead
            tone="sky"
            icon="list"
            title="Детализация по периодам"
            subtitle="Доходы, расходы и сальдо"
          />
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Период</th>
                  <th>Доходы</th>
                  <th>Расходы</th>
                  <th>Сальдо</th>
                  <th>Норма</th>
                </tr>
              </thead>
              <tbody>
                {data.buckets.length === 0 ? (
                  <tr>
                    <td colSpan={5}>Нет данных за период</td>
                  </tr>
                ) : (
                  data.buckets.map((bucket) => {
                    const net = new Decimal(bucket.incomeBase).minus(bucket.expenseBase);
                    const bucketSavings = savingsPercent(bucket.incomeBase, net.toFixed(2));
                    return (
                      <tr key={bucket.key}>
                        <td>{formatFinanceBucketLabel(bucket, preset, data.bucketKind, true)}</td>
                        <td className={Number(bucket.incomeBase) > 0 ? 'pos' : undefined}>
                          {Number(bucket.incomeBase) > 0
                            ? financeMoney(bucket.incomeBase, 'BYN')
                            : '—'}
                        </td>
                        <td className={Number(bucket.expenseBase) > 0 ? 'neg' : undefined}>
                          {Number(bucket.expenseBase) > 0
                            ? financeMoney(bucket.expenseBase, 'BYN')
                            : '—'}
                        </td>
                        <td className={net.gte(0) ? 'pos' : 'neg'}>
                          {net.isZero() ? '—' : formatSignedBase(net.toFixed(2))}
                        </td>
                        <td>{bucketSavings === null ? '—' : formatSignedPercent(bucketSavings)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td>Итого</td>
                  <td className="pos">{financeMoney(totals.incomeBase, 'BYN')}</td>
                  <td className="neg">{financeMoney(totals.expenseBase, 'BYN')}</td>
                  <td className={Number(totals.netBase) >= 0 ? 'pos' : 'neg'}>
                    {formatSignedBase(totals.netBase)}
                  </td>
                  <td>{savings === null ? '—' : formatSignedPercent(savings)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </article>

        <article className="card stats-card">
          <FinanceCardHead
            tone="green"
            icon="trend"
            title="Источники дохода"
            subtitle={rangeLabel}
          />
          {sources.length === 0 ? (
            <div className="empty-state">Доходов за период нет</div>
          ) : (
            <div>
              {sources.map((source) => (
                <div className="income-source-row" key={`${source.categoryId ?? source.name}`}>
                  <i className="dot" style={{ background: source.hex }} />
                  <span className="income-source-name">{source.name}</span>
                  <span className="income-source-meta">
                    {source.count} {pluralizeRu(source.count, 'операция', 'операции', 'операций')} ·{' '}
                    {Math.round(source.percent)}%
                  </span>
                  <span className="income-source-amount pos">
                    {financeMoney(source.amountBase, 'BYN')}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4">
            <FinanceInfoLine>
              Переводы между своими счетами не считаются доходом или расходом. Погашение кредита
              учитывается в расходах, но не меняет чистый капитал.
            </FinanceInfoLine>
          </div>
        </article>
      </div>

      <FinanceInfoLine>
        Финансовая статистика ведётся в BYN по курсам счетов и учитывает погашения кредита в
        расходах периода.
      </FinanceInfoLine>
    </div>
  );
}
