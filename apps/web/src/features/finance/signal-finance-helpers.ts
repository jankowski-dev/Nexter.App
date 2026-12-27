import { Decimal } from 'decimal.js';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCategoryTotal,
  FinanceStatisticsBucketKind,
  FinanceStatisticsMetrics,
  FinanceStatisticsTotals,
  FinanceTransferKind,
} from '@nexter/contracts';
import type { FinanceJournalRow } from './finance-view-model';

export type SignalJournalFilter = 'all' | 'income' | 'expense' | 'transfer';

export const SIGNAL_JOURNAL_FILTERS: ReadonlyArray<{
  value: SignalJournalFilter;
  label: string;
}> = [
  { value: 'all', label: 'Все' },
  { value: 'income', label: 'Доходы' },
  { value: 'expense', label: 'Расходы' },
  { value: 'transfer', label: 'Переводы' },
];

export function signalJournalCounts(
  rows: readonly FinanceJournalRow[],
): Record<SignalJournalFilter, number> {
  const counts: Record<SignalJournalFilter, number> = {
    all: 0,
    income: 0,
    expense: 0,
    transfer: 0,
  };
  for (const row of rows) {
    counts.all += 1;
    counts[row.type] += 1;
  }
  return counts;
}

export function matchesSignalJournalFilter(
  row: Pick<FinanceJournalRow, 'type'>,
  filter: SignalJournalFilter,
): boolean {
  return filter === 'all' || row.type === filter;
}

export interface SignalOverviewCategoryRow {
  key: string;
  categoryId: string | null;
  name: string;
  amountBase: string;
  count: number;
  category?: FinanceCategory;
}

/**
 * Overview lists every active category of a kind, including zero-amount ones,
 * while keeping any summary total that has no matching active category
 * (uncategorized, credit repayment or archived-with-activity) so category
 * totals never disappear from the list.
 */
export function buildSignalOverviewCategoryRows(
  categories: readonly FinanceCategory[],
  totals: readonly FinanceCategoryTotal[],
  kind: 'expense' | 'income',
): SignalOverviewCategoryRow[] {
  const active = categories
    .filter((category) => !category.archivedAt && category.kind === kind)
    .slice()
    .sort(
      (left, right) =>
        left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'ru'),
    );
  const activeIds = new Set(active.map((category) => category.id));
  const totalsByCategory = new Map<string, FinanceCategoryTotal>();
  const extraTotals: FinanceCategoryTotal[] = [];

  for (const item of totals) {
    if (item.kind !== kind) continue;
    if (item.categoryId && activeIds.has(item.categoryId)) {
      totalsByCategory.set(item.categoryId, item);
    } else {
      extraTotals.push(item);
    }
  }

  const rows: Array<SignalOverviewCategoryRow & { order: number }> = [];
  active.forEach((category, index) => {
    const total = totalsByCategory.get(category.id);
    rows.push({
      key: `category:${category.id}`,
      categoryId: category.id,
      name: category.name,
      amountBase: total?.amountBase ?? '0.00',
      count: total?.count ?? 0,
      category,
      order: index,
    });
  });
  extraTotals.forEach((item, index) => {
    rows.push({
      key: `extra:${item.categoryId ?? item.name}:${item.kind}:${index}`,
      categoryId: item.categoryId,
      name: item.name,
      amountBase: item.amountBase,
      count: item.count,
      order: active.length + index,
    });
  });

  rows.sort((left, right) => {
    const byAmount = new Decimal(right.amountBase).comparedTo(left.amountBase);
    if (byAmount !== 0) return byAmount;
    return left.order - right.order;
  });

  return rows.map((row) => ({
    key: row.key,
    categoryId: row.categoryId,
    name: row.name,
    amountBase: row.amountBase,
    count: row.count,
    category: row.category,
  }));
}

export function resolveSignalSelectedAccountId(
  accounts: readonly Pick<FinanceAccountWithBalance, 'id'>[],
  selectedId: string | null,
): string | null {
  if (selectedId && accounts.some((account) => account.id === selectedId)) return selectedId;
  return accounts[0]?.id ?? null;
}

export interface SignalStatisticsAverages {
  period: 'day' | 'month';
  incomeLabel: string;
  expenseLabel: string;
  incomeValue: string | null;
  expenseValue: string | null;
}

/**
 * Monthly presets are bucketed by month, so their averages are totals divided
 * by the real number of month buckets. Daily/weekly/monthly presets keep the
 * API's per-day metrics.
 */
export function signalStatisticsAverages(input: {
  bucketKind: FinanceStatisticsBucketKind;
  totals: Pick<FinanceStatisticsTotals, 'incomeBase' | 'expenseBase'>;
  metrics: Pick<FinanceStatisticsMetrics, 'avgIncomePerDay' | 'avgExpensePerDay'>;
  bucketCount: number;
}): SignalStatisticsAverages {
  if (input.bucketKind === 'month') {
    if (input.bucketCount <= 0) {
      return {
        period: 'month',
        incomeLabel: 'Средний доход / месяц',
        expenseLabel: 'Средний расход / месяц',
        incomeValue: null,
        expenseValue: null,
      };
    }
    const divisor = new Decimal(input.bucketCount);
    return {
      period: 'month',
      incomeLabel: 'Средний доход / месяц',
      expenseLabel: 'Средний расход / месяц',
      incomeValue: new Decimal(input.totals.incomeBase).div(divisor).toFixed(2),
      expenseValue: new Decimal(input.totals.expenseBase).div(divisor).toFixed(2),
    };
  }

  return {
    period: 'day',
    incomeLabel: 'Средний доход / день',
    expenseLabel: 'Средний расход / день',
    incomeValue: input.metrics.avgIncomePerDay,
    expenseValue: input.metrics.avgExpensePerDay,
  };
}

export const SIGNAL_TRANSFER_HINTS: Record<FinanceTransferKind, string> = {
  exchange: 'Перевод между счетами в разных валютах по курсу НБРБ',
  card_topup: 'Перевод между своими счетами; в расходах не учитывается',
  credit: 'Уменьшает долг по кредитному счёту и учитывается в расходах',
  other: 'Произвольный перевод между счетами; в расходах не учитывается',
};

export function signalTransferHint(kind: FinanceTransferKind): string {
  return SIGNAL_TRANSFER_HINTS[kind];
}

export const SIGNAL_CATEGORY_MODAL_HINT =
  'Категорию можно архивировать без удаления истории операций';
