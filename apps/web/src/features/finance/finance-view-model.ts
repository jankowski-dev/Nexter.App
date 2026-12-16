import type {
  FinanceAccountKind,
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCategoryTotal,
  FinanceCurrency,
  FinanceJournalResponse,
  FinanceMonthTotal,
  FinanceStatisticsBucket,
  FinanceStatisticsBucketKind,
  FinanceStatisticsPreset,
  FinanceStatisticsResponse,
  FinanceTransaction,
  FinanceTransfer,
  FinanceTransferKind,
} from '@nexter/contracts';
import { Decimal } from 'decimal.js';
import { categoryColorHex, categoryFallbackPalette } from './category-colors';

export const accountKindLabels: Record<FinanceAccountKind, string> = {
  cash: 'Наличные',
  card: 'Карта',
  bank: 'Банк',
  savings: 'Накопления',
  investment: 'Инвестиции',
  credit: 'Кредит',
};

export const transferKindLabels: Record<FinanceTransferKind, string> = {
  exchange: 'Обмен валют',
  card_topup: 'Пополнение карты',
  credit: 'Кредит / погашение',
  other: 'Другое',
};

export interface FinanceJournalRow {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  date: string;
  title: string;
  subtitle: string;
  amount: string;
  currency: FinanceCurrency;
  baseAmount: string;
  transaction?: FinanceTransaction;
  transfer?: FinanceTransfer;
  archived: boolean;
}

/**
 * Map the journal API response into display rows. Archived filtering and
 * sorting stay with the caller so Overview and Operations can apply their own
 * period and filter rules without duplicating the mapping.
 */
export function financeJournalRows(
  journal: FinanceJournalResponse,
  accountById: Map<string, FinanceAccountWithBalance>,
  categoryById: Map<string, FinanceCategory>,
): FinanceJournalRow[] {
  const rows: FinanceJournalRow[] = [];

  for (const transaction of journal.transactions) {
    const account = accountById.get(transaction.accountId);
    const category = transaction.categoryId ? categoryById.get(transaction.categoryId) : null;
    rows.push({
      id: `t:${transaction.id}`,
      type: transaction.kind,
      date: transaction.occurredOn,
      title: transaction.title,
      subtitle: [category?.name, account?.name].filter(Boolean).join(' · '),
      amount: transaction.amount,
      currency: transaction.currency,
      baseAmount: transaction.baseAmount,
      transaction,
      archived: Boolean(transaction.archivedAt),
    });
  }

  for (const transfer of journal.transfers) {
    const from = accountById.get(transfer.fromAccountId);
    const to = accountById.get(transfer.toAccountId);
    rows.push({
      id: `r:${transfer.id}`,
      type: 'transfer',
      date: transfer.occurredOn,
      title: transferKindLabels[transfer.kind] ?? 'Перевод',
      subtitle: `${from?.name ?? '—'} → ${to?.name ?? '—'}`,
      amount: transfer.fromAmount,
      currency: transfer.fromCurrency,
      baseAmount: transfer.fromBaseAmount,
      transfer,
      archived: Boolean(transfer.archivedAt),
    });
  }

  return rows;
}

export function financeMoney(
  value: string | number | null | undefined,
  currency: FinanceCurrency | 'BYN',
): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
}

export function monthLabel(month: string): string {
  const value = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(
    new Date(`${month}-01T12:00:00`),
  );
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function monthShortLabel(month: string): string {
  return new Intl.DateTimeFormat('ru-RU', { month: 'short' })
    .format(new Date(`${month}-01T12:00:00`))
    .replace(/\.$/, '');
}

export type FinanceCategorySectionKind = 'expense' | 'income';

export interface FinanceCategorySlice {
  key: string;
  categoryId: string | null;
  name: string;
  kind: FinanceCategorySectionKind;
  amountBase: string;
  count: number;
  percent: number;
}

export interface FinanceCategorySection {
  kind: FinanceCategorySectionKind;
  label: string;
  totalBase: string;
  slices: FinanceCategorySlice[];
}

/**
 * The summary API mixes income and expense categories in one amount-sorted
 * list. Split them into sections and compute the share inside each section so
 * the donut and the legend show meaningful parts of the same total.
 */
export function buildCategorySections(
  categories: readonly FinanceCategoryTotal[],
): FinanceCategorySection[] {
  const grouped: Record<FinanceCategorySectionKind, FinanceCategoryTotal[]> = {
    expense: [],
    income: [],
  };

  for (const category of categories) {
    const kind: FinanceCategorySectionKind = category.kind === 'income' ? 'income' : 'expense';
    grouped[kind].push(category);
  }

  const sections: FinanceCategorySection[] = [];

  for (const kind of ['expense', 'income'] as const) {
    const rows = grouped[kind];
    if (rows.length === 0) continue;

    const total = rows.reduce((sum, row) => sum.plus(row.amountBase), new Decimal(0));
    const slices = [...rows]
      .sort((left, right) => new Decimal(right.amountBase).comparedTo(left.amountBase))
      .map((row) => ({
        key: `${kind}:${row.categoryId ?? row.name}`,
        categoryId: row.categoryId,
        name: row.name,
        kind,
        amountBase: row.amountBase,
        count: row.count,
        percent: total.isZero() ? 0 : new Decimal(row.amountBase).div(total).mul(100).toNumber(),
      }));

    sections.push({
      kind,
      label: kind === 'expense' ? 'Расходы' : 'Доходы',
      totalBase: total.toFixed(2),
      slices,
    });
  }

  return sections;
}

export interface FinanceMonthlySummary {
  incomeBase: string;
  expenseBase: string;
  netBase: string;
}

/** Trim database-padded zeros without changing the stored rate value. */
export function rateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}

export function usdEquivalent(
  valueBase: string | null | undefined,
  usdRate: string | null | undefined,
): string | null {
  if (valueBase === null || valueBase === undefined || valueBase === '') return null;
  if (usdRate === null || usdRate === undefined || usdRate === '') return null;
  const rate = new Decimal(usdRate);
  if (rate.lte(0)) return null;
  return new Decimal(valueBase).div(rate).toFixed(2);
}

export function summarizeMonths(months: readonly FinanceMonthTotal[]): FinanceMonthlySummary {
  let income = new Decimal(0);
  let expense = new Decimal(0);

  for (const month of months) {
    income = income.plus(month.incomeBase);
    expense = expense.plus(month.expenseBase);
  }

  return {
    incomeBase: income.toFixed(2),
    expenseBase: expense.toFixed(2),
    netBase: income.minus(expense).toFixed(2),
  };
}

export function formatShare(percent: number): string {
  if (!Number.isFinite(percent) || percent <= 0) return '0%';
  return percent >= 10 ? `${percent.toFixed(0)}%` : `${percent.toFixed(1)}%`;
}

export function hasMonthlyMovement(months: readonly FinanceMonthTotal[]): boolean {
  return months.some(
    (month) => new Decimal(month.incomeBase).gt(0) || new Decimal(month.expenseBase).gt(0),
  );
}

export function todayIso(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function signedFinanceMoney(
  value: string | number | null | undefined,
  currency: FinanceCurrency | 'BYN' = 'BYN',
): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const sign = number > 0 ? '+' : number < 0 ? '−' : '';
  return `${sign}${financeMoney(Math.abs(number), currency).replace(/\u00a0/g, ' ')}`;
}

export function formatSignedBase(value: string | number | null | undefined): string {
  return signedFinanceMoney(value, 'BYN');
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  return `${sign}${formatted}%`;
}

export function savingsPercent(incomeBase: string, netBase: string): number | null {
  const income = new Decimal(incomeBase);
  if (income.lte(0)) return null;
  return new Decimal(netBase).div(income).mul(100).toNumber();
}

export function formatCompactBase(value: string | number): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  if (Math.abs(number) >= 1000) {
    return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(number / 1000)} тыс.`;
  }
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(number);
}

export interface FinanceExpenseBreakdownItem {
  key: string;
  categoryId: string | null;
  name: string;
  amountBase: string;
  count: number;
  percent: number;
  hex: string;
  isRest: boolean;
}

const specialCategoryHex: Record<string, string> = {
  'Погашение кредита': '#f43f5e',
  'Без категории': '#94a3b8',
};

export function categoryHexFor(
  category: FinanceCategory | undefined,
  name: string,
  index = 0,
): string {
  if (category?.color && categoryColorHex[category.color]) {
    return categoryColorHex[category.color]!;
  }
  if (specialCategoryHex[name]) return specialCategoryHex[name]!;
  if (category) return categoryColorHex.default;
  return categoryFallbackPalette[index % categoryFallbackPalette.length]!;
}

export function buildExpenseBreakdown(
  totals: readonly FinanceCategoryTotal[],
  categories: readonly FinanceCategory[],
  limit = 6,
): FinanceExpenseBreakdownItem[] {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const expenses = totals
    .filter((item) => item.kind !== 'income')
    .slice()
    .sort((left, right) => new Decimal(right.amountBase).comparedTo(left.amountBase));
  const total = expenses.reduce((sum, item) => sum.plus(item.amountBase), new Decimal(0));
  const toItem = (
    item: FinanceCategoryTotal,
    index: number,
    nameOverride?: string,
  ): FinanceExpenseBreakdownItem => {
    const category = item.categoryId ? categoryById.get(item.categoryId) : undefined;
    const name = nameOverride ?? item.name;
    return {
      key: `${item.categoryId ?? name}`,
      categoryId: item.categoryId,
      name,
      amountBase: item.amountBase,
      count: item.count,
      percent: total.isZero() ? 0 : new Decimal(item.amountBase).div(total).mul(100).toNumber(),
      hex: categoryHexFor(category, item.name, index),
      isRest: false,
    };
  };

  if (expenses.length <= limit) return expenses.map((item, index) => toItem(item, index));
  const top = expenses.slice(0, limit).map((item, index) => toItem(item, index));
  const rest = expenses.slice(limit);
  const restAmount = rest.reduce((sum, item) => sum.plus(item.amountBase), new Decimal(0));
  return [
    ...top,
    {
      key: 'rest',
      categoryId: null,
      name: `Прочие (${rest.length})`,
      amountBase: restAmount.toFixed(2),
      count: rest.reduce((sum, item) => sum + item.count, 0),
      percent: total.isZero() ? 0 : restAmount.div(total).mul(100).toNumber(),
      hex: '#94a3b8',
      isRest: true,
    },
  ];
}

const MONTHS_GENITIVE_RU = [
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

const MONTHS_NOMINATIVE_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const MONTHS_SHORT_RU = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

export function financeMonthTitle(isoMonth: string): string {
  const [year, month] = isoMonth.split('-').map(Number);
  return `${MONTHS_NOMINATIVE_RU[month - 1]} ${year}`;
}

function monthTitleLabel(isoMonth: string): string {
  return financeMonthTitle(isoMonth);
}

function monthShortRu(isoMonth: string): string {
  const month = Number(isoMonth.slice(5, 7));
  return MONTHS_SHORT_RU[month - 1] ?? '';
}

function dateParts(isoDate: string): [number, number, number] {
  return isoDate.split('-').map(Number) as [number, number, number];
}

function longDateLabel(isoDate: string): string {
  const [year, month, day] = dateParts(isoDate);
  return `${day} ${MONTHS_GENITIVE_RU[month - 1]} ${year}`;
}

function dayMonthLabel(isoDate: string): string {
  const [, month, day] = dateParts(isoDate);
  return `${day} ${MONTHS_GENITIVE_RU[month - 1]}`;
}

function shortDayMonthLabel(isoDate: string): string {
  const [, month, day] = dateParts(isoDate);
  return `${day} ${MONTHS_GENITIVE_RU[month - 1].slice(0, 3)}`;
}

const WEEKDAYS_RU = [
  'воскресенье',
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
];

export function financeDayLabel(isoDate: string): string {
  return dayMonthLabel(isoDate);
}

export function financeJournalDateLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00`);
  return `${dayMonthLabel(isoDate)}, ${WEEKDAYS_RU[date.getDay()]}`;
}

export function formatFinanceRangeLabel(
  stats: Pick<FinanceStatisticsResponse, 'preset' | 'from' | 'to'>,
): string {
  if (!stats.from || !stats.to) return 'Нет операций';
  const [fromYear, fromMonth] = dateParts(stats.from);
  const [toYear, toMonth, toDay] = dateParts(stats.to);

  if (stats.preset === 'day') return longDateLabel(stats.from);
  if (stats.preset === 'month') return monthTitleLabel(stats.from.slice(0, 7));
  if (stats.preset === 'week' && fromYear === toYear && fromMonth === toMonth) {
    return `${dateParts(stats.from)[2]} — ${toDay} ${MONTHS_GENITIVE_RU[toMonth - 1]} ${toYear}`;
  }
  if (fromYear === toYear) {
    return `${dayMonthLabel(stats.from)} — ${dayMonthLabel(stats.to)} ${toYear}`;
  }
  return `${longDateLabel(stats.from)} — ${longDateLabel(stats.to)}`;
}

export function formatFinanceBucketLabel(
  bucket: FinanceStatisticsBucket,
  preset: FinanceStatisticsPreset,
  bucketKind: FinanceStatisticsBucketKind,
  forTable = false,
): string {
  if (bucketKind === 'month') {
    return forTable
      ? monthTitleLabel(bucket.key.slice(0, 7))
      : monthShortRu(bucket.key.slice(0, 7));
  }
  const [, fromMonth, fromDay] = dateParts(bucket.from);
  const [, toMonth, toDay] = dateParts(bucket.to);
  if (preset === 'day' || (bucket.from === bucket.to && fromMonth === toMonth)) {
    return shortDayMonthLabel(bucket.from);
  }
  if (fromMonth === toMonth) {
    return `${fromDay}–${toDay} ${MONTHS_GENITIVE_RU[toMonth - 1].slice(0, 3)}`;
  }
  return `${shortDayMonthLabel(bucket.from)}–${shortDayMonthLabel(bucket.to)}`;
}

export type FinanceJournalFilter = 'all' | 'income' | 'expense' | 'transfer' | 'cancelled';
export type FinanceJournalSort = 'date' | 'amount';

export function journalRowsForView(
  rows: readonly FinanceJournalRow[],
  filter: FinanceJournalFilter,
  search: string,
  sort: FinanceJournalSort,
): FinanceJournalRow[] {
  const query = search.trim().toLowerCase();
  return rows
    .filter((item) => {
      if (filter === 'cancelled') return item.archived;
      if (item.archived) return false;
      return filter === 'all' || item.type === filter;
    })
    .filter((item) => {
      if (!query) return true;
      return [item.title, item.subtitle, item.amount, item.baseAmount, item.date, item.currency]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    })
    .slice()
    .sort((left, right) => {
      if (sort === 'amount') {
        const byAmount = Math.abs(Number(right.baseAmount)) - Math.abs(Number(left.baseAmount));
        if (byAmount !== 0) return byAmount;
      }
      return right.date.localeCompare(left.date) || right.id.localeCompare(left.id);
    });
}

export interface FinanceJournalDayGroup {
  date: string;
  rows: FinanceJournalRow[];
  netBase: string;
}

export function groupJournalRows(rows: readonly FinanceJournalRow[]): FinanceJournalDayGroup[] {
  const groups = new Map<string, FinanceJournalRow[]>();
  for (const row of rows) {
    const existing = groups.get(row.date);
    if (existing) existing.push(row);
    else groups.set(row.date, [row]);
  }
  return [...groups.entries()].map(([date, dayRows]) => {
    let net = new Decimal(0);
    for (const row of dayRows) {
      if (row.type === 'income') net = net.plus(row.baseAmount);
      if (row.type === 'expense') net = net.minus(row.baseAmount);
    }
    return { date, rows: dayRows, netBase: net.toFixed(2) };
  });
}
