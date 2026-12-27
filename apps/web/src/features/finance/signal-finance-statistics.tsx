import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type {
  FinanceCategory,
  FinanceStatisticsPreset,
  FinanceStatisticsResponse,
} from '@nexter/contracts';
import { fetchFinanceStatistics, fetchFinanceSummary } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { currentFinanceMonth } from './finance-period';
import { savingsPercent, formatFinanceRangeLabel } from './finance-view-model';
import { signalStatisticsAverages } from './signal-finance-helpers';
import {
  SignalIcon,
  SignalKpi,
  SignalPageHead,
  financeNumber,
  financeSigned,
  localIsoDate,
  monthShortTitle,
  monthTitleFromKey,
  signalCategoryHex,
  signalCategoryIconName,
  type SignalIconName,
} from './signal-finance-shared';

const PERIODS: ReadonlyArray<{ value: FinanceStatisticsPreset; label: string }> = [
  { value: 'day', label: 'День' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
  { value: 'ytd', label: 'С начала года' },
  { value: 'year', label: 'Год' },
  { value: 'all', label: 'Всё время' },
];

interface BreakdownSegment {
  key: string;
  name: string;
  amount: number;
  hex: string;
  icon: SignalIconName;
}

function buildBreakdownSegments(
  categories: FinanceCategory[],
  items: FinanceStatisticsResponse['expenseCategories'],
): BreakdownSegment[] {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const sorted = items
    .slice()
    .sort((left, right) => Number(right.amountBase) - Number(left.amountBase));
  const top = sorted.slice(0, 6);
  const rest = sorted.slice(6);
  const segments: BreakdownSegment[] = top.map((item, index) => {
    const category = item.categoryId ? categoryById.get(item.categoryId) : undefined;
    const hex = signalCategoryHex(category?.color ?? null, index);
    const icon = category ? signalCategoryIconName(category) : ('grid' as SignalIconName);
    return {
      key: item.categoryId ?? item.name,
      name: item.name,
      amount: Number(item.amountBase),
      hex,
      icon,
    };
  });
  if (rest.length > 0) {
    segments.push({
      key: 'rest',
      name: 'Остальные',
      amount: rest.reduce((sum, item) => sum + Number(item.amountBase), 0),
      hex: '#94a3b8',
      icon: 'grid',
    });
  }
  return segments;
}

function breakdownTotalOf(segments: BreakdownSegment[]): number {
  return segments.reduce((sum, segment) => sum + segment.amount, 0);
}

export function SignalFinanceStatistics({
  tabs,
  categories,
}: {
  tabs: ReactNode;
  categories: FinanceCategory[];
}) {
  const [preset, setPreset] = useState<FinanceStatisticsPreset>('year');
  const [breakdown, setBreakdown] = useState<'expense' | 'income'>('expense');
  const [anchor] = useState(localIsoDate);
  const stats = useQuery({
    queryKey: ['finance-statistics', preset, anchor],
    queryFn: () => fetchFinanceStatistics({ preset, anchor }),
  });
  const todayStats = useQuery({
    queryKey: ['finance-statistics', 'day', anchor],
    queryFn: () => fetchFinanceStatistics({ preset: 'day', anchor }),
  });
  const monthly = useQuery({
    queryKey: ['finance-summary', 'signal-stats-monthly', currentFinanceMonth()],
    queryFn: () => fetchFinanceSummary({ month: currentFinanceMonth(), months: 12 }),
  });

  const expenseSegments = useMemo(
    () => buildBreakdownSegments(categories, stats.data?.expenseCategories ?? []),
    [categories, stats.data],
  );
  const incomeSegments = useMemo(
    () => buildBreakdownSegments(categories, stats.data?.incomeCategories ?? []),
    [categories, stats.data],
  );

  if (stats.isPending) {
    return (
      <div className="fa-page">
        <SignalPageHead title="Статистика" meta={<span className="fa-badge neutral">…</span>} />
        {tabs}
        <div className="fa-empty">Загрузка…</div>
      </div>
    );
  }

  if (stats.isError || !stats.data) {
    return (
      <div className="fa-page">
        <SignalPageHead title="Статистика" />
        {tabs}
        <div className="fa-empty">
          <b>{toRussianError(stats.error, 'Не удалось загрузить статистику финансов')}</b>
          <button
            type="button"
            className="fa-btn sm"
            style={{ marginLeft: 8 }}
            onClick={() => void stats.refetch()}
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  const data = stats.data;
  const totals = data.totals;
  const rangeLabel =
    data.from && data.to ? formatFinanceRangeLabel(data) : `${anchor.slice(0, 4)} год`;
  const operationsRangeLabel = formatFinanceRangeLabel(data);
  const savings = savingsPercent(totals.incomeBase, totals.netBase);
  const operationsCount = totals.incomeCount + totals.expenseCount;
  const averages = signalStatisticsAverages({
    bucketKind: data.bucketKind,
    totals,
    metrics: data.metrics,
    bucketCount: data.buckets.length,
  });
  const todayExpense = todayStats.data?.totals.expenseBase ?? '0.00';
  const creditRepaid = data.metrics.creditRepaidBase;
  const creditRepaidNumber = Number(creditRepaid);
  const todayCardLabel = ['day', 'month'].includes(preset)
    ? 'Сегодня / погашения'
    : 'Сегодня потрачено';

  const monthlyMonths = monthly.data?.months ?? [];
  const showMonths = ['day', 'week', 'month'].includes(preset)
    ? monthlyMonths.slice(-6)
    : monthlyMonths;
  const maxMonth = Math.max(
    1,
    ...showMonths.map((month) => Math.max(Number(month.incomeBase), Number(month.expenseBase))),
  );

  const activeSegments = breakdown === 'income' ? incomeSegments : expenseSegments;
  const breakdownTotal = breakdownTotalOf(activeSegments);
  let accPct = 0;
  const donutGradient =
    activeSegments.length > 0 && breakdownTotal > 0
      ? activeSegments
          .map((segment) => {
            const from = accPct;
            accPct += (segment.amount / breakdownTotal) * 100;
            return `${segment.hex} ${from.toFixed(2)}% ${accPct.toFixed(2)}%`;
          })
          .join(', ')
      : '#e8edf5 0 100%';

  return (
    <div className="fa-page">
      <SignalPageHead
        title="Статистика"
        meta={<span className="fa-badge neutral">{rangeLabel}</span>}
      />
      {tabs}
      <div className="fa-pill-row" role="tablist" aria-label="Период статистики">
        {PERIODS.map((period) => (
          <button
            key={period.value}
            type="button"
            className={`fa-pill${period.value === preset ? ' active' : ''}`}
            data-testid={`finance-stats-period-${period.value}`}
            role="tab"
            aria-selected={period.value === preset}
            onClick={() => setPreset(period.value)}
          >
            {period.label}
          </button>
        ))}
      </div>

      <div className="fa-grid-4">
        <SignalKpi
          label="Доходы"
          valueClass="pos"
          value={`+${financeNumber(totals.incomeBase, 0)} BYN`}
          sub={`${totals.incomeCount} ${totals.incomeCount === 1 ? 'операция' : totals.incomeCount >= 2 && totals.incomeCount <= 4 ? 'операции' : 'операций'}`}
          icon="arrowDown"
          tone="mint"
        />
        <SignalKpi
          label="Расходы"
          valueClass="neg"
          value={`−${financeNumber(totals.expenseBase, 0)} BYN`}
          sub={`${totals.expenseCount} ${totals.expenseCount === 1 ? 'операция' : totals.expenseCount >= 2 && totals.expenseCount <= 4 ? 'операции' : 'операций'}`}
          icon="arrowUp"
          tone="rose"
        />
        <SignalKpi
          label="Чистый поток"
          valueClass={Number(totals.netBase) >= 0 ? 'pos' : 'neg'}
          value={`${financeSigned(totals.netBase, 0)} BYN`}
          icon="swap"
          tone="ice"
        />
        <SignalKpi
          label="Норма сбережений"
          value={savings == null ? '—' : `${financeNumber(savings, 2)}%`}
          icon="percent"
          tone="lav"
        />
        <SignalKpi
          label="Операций"
          value={operationsCount}
          sub={operationsRangeLabel}
          icon="list"
          tone="ice"
        />
        <SignalKpi
          label={averages.incomeLabel}
          value={
            averages.incomeValue == null ? '—' : `${financeNumber(averages.incomeValue, 0)} BYN`
          }
          icon="arrowDown"
          tone="mint"
        />
        <SignalKpi
          label={averages.expenseLabel}
          value={
            averages.expenseValue == null ? '—' : `${financeNumber(averages.expenseValue, 0)} BYN`
          }
          icon="arrowUp"
          tone="rose"
        />
        <SignalKpi
          label={todayCardLabel}
          value={`${financeNumber(todayExpense, 2)} BYN`}
          sub={
            creditRepaidNumber > 0
              ? `${financeNumber(creditRepaid, 0)} BYN погашений кредита`
              : undefined
          }
          icon="calendar"
          tone="lav"
        />
      </div>

      <section className="fa-card">
        <div className="fa-card-head">
          <div>
            <h3>Денежный поток по месяцам</h3>
          </div>
          <div className="fa-chart-legend">
            <span>
              <i style={{ background: 'var(--cobalt)' }} />
              Доходы
            </span>
            <span>
              <i style={{ background: 'var(--danger)' }} />
              Расходы
            </span>
          </div>
        </div>
        {showMonths.length > 0 ? (
          <div className="fa-bars" style={{ height: 190 }}>
            {showMonths.map((month) => {
              const income = Number(month.incomeBase);
              const expense = Number(month.expenseBase);
              return (
                <div
                  className="fa-bar-col"
                  key={month.month}
                  title={`${monthTitleFromKey(month.month)}: доходы ${financeNumber(income, 0)}, расходы ${financeNumber(expense, 0)} BYN`}
                >
                  <div className="fa-bar-pair">
                    <i
                      className="inc"
                      style={{
                        height: `${Math.round((income / maxMonth) * 100)}%`,
                        visibility: income > 0 ? 'visible' : 'hidden',
                      }}
                    />
                    <i
                      className="exp"
                      style={{
                        height: `${Math.round((expense / maxMonth) * 100)}%`,
                        visibility: expense > 0 ? 'visible' : 'hidden',
                      }}
                    />
                  </div>
                  <small>{monthShortTitle(month.month)}</small>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="fa-empty">Нет данных за период</div>
        )}
        {showMonths.length > 0 ? (
          <div className="fa-table-wrap" style={{ marginTop: 12 }}>
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Месяц</th>
                  <th className="num">Доходы</th>
                  <th className="num">Расходы</th>
                  <th className="num">Сальдо</th>
                  <th className="num">Норма сбережений</th>
                  <th className="num">Операций</th>
                </tr>
              </thead>
              <tbody>
                {showMonths.map((month) => {
                  const monthSavings = savingsPercent(month.incomeBase, month.netBase);
                  const netValue = Number(month.netBase);
                  const transactions = month.incomeCount + month.expenseCount;
                  return (
                    <tr key={month.month}>
                      <td>{monthTitleFromKey(month.month)}</td>
                      <td className="num pos">+{financeNumber(month.incomeBase, 0)} BYN</td>
                      <td className="num neg">−{financeNumber(month.expenseBase, 0)} BYN</td>
                      <td className={`num ${netValue >= 0 ? 'pos' : 'neg'}`}>
                        <b>{financeSigned(month.netBase, 0)} BYN</b>
                      </td>
                      <td className="num">
                        {monthSavings != null ? `${financeNumber(monthSavings, 2)}%` : '—'}
                      </td>
                      <td className="num">{transactions}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="fa-card fa-breakdown-card">
        <div className="fa-card-head">
          <div>
            <h3>Структура</h3>
          </div>
          <div className="fa-pill-row">
            <button
              type="button"
              className={`fa-pill${breakdown === 'expense' ? ' active' : ''}`}
              data-testid="finance-stats-breakdown-expense"
              aria-pressed={breakdown === 'expense'}
              onClick={() => setBreakdown('expense')}
            >
              Расходы
            </button>
            <button
              type="button"
              className={`fa-pill${breakdown === 'income' ? ' active' : ''}`}
              data-testid="finance-stats-breakdown-income"
              aria-pressed={breakdown === 'income'}
              onClick={() => setBreakdown('income')}
            >
              Доходы
            </button>
          </div>
        </div>
        <div className="fa-breakdown-body">
          <div
            className="fa-donut"
            role="img"
            aria-label={`${breakdown === 'income' ? 'Источники доходов' : 'Структура расходов'} за период`}
            style={{ background: `conic-gradient(${donutGradient})` }}
          >
            <div className="fa-donut-hole">
              <small>{breakdown === 'income' ? 'Доходы' : 'Расходы'}</small>
              <b>{financeNumber(breakdownTotal, 0)}</b>
              <span>BYN</span>
            </div>
          </div>
          <div className="fa-breakdown-legend">
            {activeSegments.map((segment) => {
              const pct =
                breakdownTotal > 0 ? Math.round((segment.amount / breakdownTotal) * 100) : 0;
              return (
                <div className="fa-breakdown-row" key={segment.key}>
                  <span
                    className="fa-ic-square"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      color: segment.hex,
                      background: `color-mix(in srgb, ${segment.hex} 13%, white)`,
                    }}
                  >
                    <SignalIcon name={segment.icon} size={14} />
                  </span>
                  <span className="fa-breakdown-name">
                    <b>{segment.name}</b>
                    <small>{pct}%</small>
                  </span>
                  <span className="fa-breakdown-bar">
                    <i style={{ width: `${pct}%`, background: segment.hex }} />
                  </span>
                  <span className="fa-breakdown-val">
                    {financeNumber(segment.amount, 0)} <small>BYN</small>
                  </span>
                </div>
              );
            })}
            {activeSegments.length === 0 ? (
              <div className="fa-empty">Нет данных за период</div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
