import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCurrency,
  FinanceJournalResponse,
  FinanceStatisticsResponse,
  FinanceTransaction,
  FinanceTransfer,
  FinanceTransferKind,
} from '@nexter/contracts';
import { Decimal } from 'decimal.js';

const transferKindLabels: Record<FinanceTransferKind, string> = {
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

export function savingsPercent(incomeBase: string, netBase: string): number | null {
  const income = new Decimal(incomeBase);
  if (income.lte(0)) return null;
  return new Decimal(netBase).div(income).mul(100).toNumber();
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

function financeMonthTitle(isoMonth: string): string {
  const [year, month] = isoMonth.split('-').map(Number);
  return `${MONTHS_NOMINATIVE_RU[month - 1]} ${year}`;
}

function monthTitleLabel(isoMonth: string): string {
  return financeMonthTitle(isoMonth);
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
