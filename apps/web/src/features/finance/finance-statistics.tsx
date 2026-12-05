import { MonthPicker } from '@/components/ui/date-picker';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchFinanceFxRates, fetchFinanceSummary } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
import type { FinanceAccountWithBalance, FinanceCategory } from '@nexter/contracts';
import {
  currentFinanceMonth,
  financePeriodDays,
  financePeriodLabels,
  financePeriodRange,
  type FinancePeriodPreset,
} from './finance-period';
import { financeMoney as money } from './finance-view-model';
import {
  FinanceAccountsBlock,
  FinanceCategoriesBlock,
  FinanceMonthsBlock,
  Kpi,
} from './finance-visuals';
import { CryptoStatistics } from './statistics/crypto-statistics';

type StatisticsView = 'finance' | 'crypto';

function initialView(): StatisticsView {
  if (typeof window === 'undefined') return 'finance';
  return new URLSearchParams(window.location.search).get('view') === 'crypto'
    ? 'crypto'
    : 'finance';
}

export function FinanceStatistics({
  accounts,
  categories,
  onManageAccounts,
  onAddExpense,
}: {
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  onManageAccounts?: () => void;
  onAddExpense?: () => void;
}) {
  const [view, setView] = useState<StatisticsView>(initialView);
  const [period, setPeriod] = useState<FinancePeriodPreset>('current');
  const [customMonth, setCustomMonth] = useState(currentFinanceMonth);
  const periodRange = useMemo(() => financePeriodRange(period, customMonth), [period, customMonth]);
  const periodDays = useMemo(() => financePeriodDays(period, periodRange), [period, periodRange]);
  const summary = useQuery({
    queryKey: [
      'finance-summary',
      periodRange.from ?? null,
      periodRange.to ?? null,
      periodRange.all,
      periodRange.month,
    ],
    queryFn: () =>
      fetchFinanceSummary({
        month: periodRange.month,
        months: 12,
        from: periodRange.from,
        to: periodRange.to,
        all: periodRange.all,
      }),
    enabled: view === 'finance',
  });
  const fxRates = useQuery({
    queryKey: ['finance-fx-rates'],
    queryFn: fetchFinanceFxRates,
    enabled: view === 'finance',
  });
  const categoryRows = categories;
  const categoryColorById = new Map(categoryRows.map((category) => [category.id, category.color]));
  const rateRows = fxRates.data?.rates ?? [];
  const usdRate =
    rateRows.find((rate) => rate.currency === 'USD')?.rate ??
    accounts.find((account) => account.currency === 'USD' && !account.archivedAt)?.fxRate ??
    null;
  const avgIncome =
    summary.data && periodDays
      ? new Decimal(summary.data.incomeBase).div(periodDays).toFixed(2)
      : null;
  const avgExpense =
    summary.data && periodDays
      ? new Decimal(summary.data.expenseBase).div(periodDays).toFixed(2)
      : null;

  function changeView(next: StatisticsView): void {
    setView(next);
    window.history.replaceState(null, '', `/finance/statistics?view=${next}`);
  }

  return (
    <div className="space-y-4">
      <SegmentedControl
        value={view}
        onChange={changeView}
        ariaLabel="Разделы статистики"
        role="tablist"
        options={[
          { value: 'finance', label: 'Финансы' },
          { value: 'crypto', label: 'Крипта' },
        ]}
      />

      {view === 'crypto' ? <CryptoStatistics /> : null}

      {view === 'finance' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={period}
              onChange={setPeriod}
              ariaLabel="Период статистики"
              options={(Object.keys(financePeriodLabels) as FinancePeriodPreset[]).map((value) => ({
                value,
                label: financePeriodLabels[value],
              }))}
            />
            {period === 'custom' ? (
              <div className="w-44">
                <MonthPicker
                  label="Месяц периода"
                  value={customMonth}
                  onChange={(value) => setCustomMonth(value || currentFinanceMonth())}
                  clearable={false}
                />
              </div>
            ) : null}
            <span className="text-xs text-zinc-500">{periodRange.label}</span>
          </div>

          {summary.isPending ? <LoadingRows rows={6} /> : null}
          {summary.isError ? (
            <ErrorState
              message={toRussianError(summary.error, 'Не удалось загрузить статистику финансов')}
              onRetry={() => void summary.refetch()}
            />
          ) : null}

          {!summary.isPending && !summary.isError && summary.data ? (
            <div className="space-y-8">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <Kpi
                  label="Средний расход в день"
                  value={periodDays ? money(avgExpense, 'BYN') : '—'}
                  hint={periodDays ? `${periodDays} дн. периода` : 'За всё время'}
                  tone="text-red-700"
                  surface="rose"
                />
                <Kpi
                  label="Средний доход в день"
                  value={periodDays ? money(avgIncome, 'BYN') : '—'}
                  hint={periodDays ? `${periodDays} дн. периода` : 'За всё время'}
                  tone="text-emerald-700"
                  surface="emerald"
                />
                <Kpi
                  label="Расходы"
                  value={money(summary.data.expenseBase, 'BYN')}
                  hint={periodRange.label}
                  tone="text-red-700"
                  surface="rose"
                />
                <Kpi
                  label="Доходы"
                  value={money(summary.data.incomeBase, 'BYN')}
                  hint={periodRange.label}
                  tone="text-emerald-700"
                  surface="emerald"
                />
                <Kpi
                  label="Чистый поток"
                  value={money(summary.data.netBase, 'BYN')}
                  hint="Доходы − расходы"
                  tone={
                    Number(summary.data.netBase ?? 0) >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }
                  surface="sky"
                />
                <Kpi
                  label="Чистый капитал"
                  value={money(summary.data.netWorthBase, 'BYN')}
                  hint={`Активы ${money(summary.data.assetsBase, 'BYN')} · кредит ${money(summary.data.liabilitiesBase, 'BYN')}`}
                  surface="violet"
                />
              </div>
              <p className="text-xs text-zinc-500">
                Погашение кредита уменьшает долг и входит в расходы; итоговый капитал при этом не
                меняется. Сама операция — во вкладке «Операции».
              </p>

              <div className="grid items-stretch gap-6 xl:grid-cols-2">
                <FinanceAccountsBlock
                  accounts={accounts}
                  assetsBase={summary.data.assetsBase}
                  liabilitiesBase={summary.data.liabilitiesBase}
                  netWorthBase={summary.data.netWorthBase}
                  onManage={onManageAccounts ?? (() => undefined)}
                />
                <FinanceCategoriesBlock
                  categories={summary.data.categories}
                  colorById={categoryColorById}
                  periodLabel={periodRange.label}
                  onAddExpense={onAddExpense ?? (() => undefined)}
                />
              </div>

              <FinanceMonthsBlock months={summary.data.months} usdRate={usdRate} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
