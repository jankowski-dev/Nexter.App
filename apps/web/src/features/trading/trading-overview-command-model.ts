import { Decimal } from 'decimal.js';
import type { Account, Asset, Transaction } from '@nexter/contracts';

const TYPE_LABELS: Record<string, string> = {
  trade: 'Сделка',
  transfer: 'Перевод',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  fee: 'Сбор',
  income: 'Доход',
  adjustment: 'Корректировка',
};

const SUBTYPE_LABELS: Record<string, string> = {
  buy: 'Покупка',
  sell: 'Продажа',
  swap: 'Обмен',
  transfer: 'Перевод',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  fee: 'Сбор',
  income: 'Доход',
  adjustment: 'Корректировка',
};

export interface RecentOperationRow {
  id: string;
  title: string;
  subtitle: string;
  signedUsd: string;
  tone: 'positive' | 'negative' | 'neutral';
  occurredAt: string;
  symbol: string;
  logoUrl: string | null;
  kind: 'deposit' | 'buy' | 'sell' | 'withdrawal' | 'adjustment' | 'other';
}

export function buildRecentOperationRows(
  transactions: readonly Transaction[],
  assets: ReadonlyMap<string, Asset>,
  accounts: ReadonlyMap<string, Pick<Account, 'id' | 'name'>>,
): RecentOperationRow[] {
  return transactions.map((transaction) => {
    const activePostings = transaction.postings.filter((posting) => posting.amount !== '0');
    const primaryPosting = activePostings[0] ?? transaction.postings[0];
    const primaryAsset = primaryPosting ? assets.get(primaryPosting.assetId) : undefined;
    const primaryAccount = primaryPosting ? accounts.get(primaryPosting.accountId) : undefined;
    const actionLabel =
      transaction.subtype === 'swap'
        ? 'Обмен'
        : transaction.type === 'trade'
          ? (SUBTYPE_LABELS[transaction.subtype] ??
            SUBTYPE_LABELS[transaction.type] ??
            transaction.type)
          : (TYPE_LABELS[transaction.type] ?? transaction.type);
    const symbol = primaryAsset?.symbol ?? '';
    const title = symbol ? `${actionLabel} ${symbol}` : actionLabel;
    const subtitle =
      primaryAccount?.name ??
      (transaction.notes?.trim() || primaryAsset?.name || transaction.source || '—');
    const amount = transaction.postings.reduce((max, posting) => {
      const value = new Decimal(posting.usdValue || '0').abs();
      return value.gt(max) ? value : max;
    }, new Decimal(0));
    const postingsUsd = transaction.postings.reduce(
      (sum, posting) => sum.plus(new Decimal(posting.usdValue || '0')),
      new Decimal(0),
    );
    const isPositive =
      transaction.type === 'deposit' ||
      transaction.type === 'income' ||
      (transaction.type === 'trade' && transaction.subtype === 'sell') ||
      (transaction.type === 'adjustment' && postingsUsd.gte(0));
    const isNeutral = amount.isZero();
    const signed = isNeutral ? new Decimal(0) : isPositive ? amount : amount.neg();
    const kind: RecentOperationRow['kind'] =
      transaction.type === 'deposit'
        ? 'deposit'
        : transaction.type === 'withdrawal'
          ? 'withdrawal'
          : transaction.type === 'adjustment'
            ? 'adjustment'
            : transaction.type === 'trade' && transaction.subtype === 'buy'
              ? 'buy'
              : transaction.type === 'trade' && transaction.subtype === 'sell'
                ? 'sell'
                : 'other';

    return {
      id: transaction.id,
      title,
      subtitle,
      signedUsd: signed.toFixed(2),
      tone: isNeutral ? 'neutral' : isPositive ? 'positive' : 'negative',
      occurredAt: transaction.occurredAt,
      symbol,
      logoUrl: primaryAsset?.logoUrl ?? null,
      kind,
    };
  });
}
