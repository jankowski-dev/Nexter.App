import { Decimal } from 'decimal.js';
import type {
  Account,
  Asset,
  BotPosition,
  BotSummary,
  PortfolioTokenSummary,
  Transaction,
} from '@nexter/contracts';

export type CommandPositionFilter = 'all' | 'active' | 'losing' | 'profitable';

export interface CommandPortfolioSummary {
  invested: string;
  currentValue: string;
  positive: string;
  negative: string;
  total: string;
  totalNumber: number;
  daily: string;
  capital: string;
  cashUsd: string;
  deposits: string;
  capitalDiff: string | null;
  pnlPercent: number;
  activeOrdersCount: number;
  activeTokenCount: number;
  activeTokens: Asset[];
  stablesShare: number;
  positionsShare: number;
}

function sumUsd(values: readonly string[]): string {
  return values
    .reduce((total, value) => total.plus(new Decimal(value || '0')), new Decimal(0))
    .toFixed(2);
}

export function buildCommandPortfolioSummary({
  summaries,
  cashUsd,
  depositsUsd,
  closedPnlTodayUsd,
}: {
  summaries: readonly PortfolioTokenSummary[];
  cashUsd: string;
  depositsUsd: string;
  closedPnlTodayUsd: string;
}): CommandPortfolioSummary {
  const invested = sumUsd(summaries.map((item) => item.investedUsd));
  const currentValue = sumUsd(summaries.map((item) => item.currentValueUsd));
  const positive = sumUsd(summaries.map((item) => item.positiveUnrealizedUsd));
  const negative = sumUsd(summaries.map((item) => item.negativeUnrealizedUsd));
  const total = new Decimal(positive).minus(negative).toFixed(2);
  const totalNumber = Number(total);
  const capital = new Decimal(cashUsd).plus(currentValue).toFixed(2);
  const deposits = new Decimal(depositsUsd || '0');
  const capitalDiff = deposits.gt(0)
    ? new Decimal(capital).div(deposits).minus(1).mul(100).toFixed(2)
    : null;
  const pnlPercent = new Decimal(invested).gt(0)
    ? new Decimal(total).div(invested).mul(100).toNumber()
    : 0;
  const activeTokens = summaries
    .filter((item) => item.openOrdersCount > 0)
    .map((item) => item.asset);
  const activeOrdersCount = summaries.reduce((sum, item) => sum + item.openOrdersCount, 0);
  const capitalNumber = Number(capital);
  const positionsShare = capitalNumber > 0 ? (Number(currentValue) / capitalNumber) * 100 : 0;
  const stablesShare = capitalNumber > 0 ? (Number(cashUsd) / capitalNumber) * 100 : 0;

  return {
    invested,
    currentValue,
    positive,
    negative,
    total,
    totalNumber,
    daily: new Decimal(closedPnlTodayUsd || '0').toFixed(2),
    capital,
    cashUsd: new Decimal(cashUsd || '0').toFixed(2),
    deposits: deposits.toFixed(2),
    capitalDiff,
    pnlPercent,
    activeOrdersCount,
    activeTokenCount: activeTokens.length,
    activeTokens,
    stablesShare,
    positionsShare,
  };
}

export function filterCommandSummaries(
  summaries: readonly PortfolioTokenSummary[],
  filter: CommandPositionFilter,
): PortfolioTokenSummary[] {
  if (filter === 'all' || filter === 'active') return [...summaries];
  return summaries.filter((item) => {
    const value = new Decimal(item.totalPnlUsd || '0');
    return filter === 'losing' ? value.lt(0) : value.gt(0);
  });
}

export interface CommandBotsSummary {
  invested: string;
  currentValue: string;
  positive: string;
  negative: string;
  total: string;
  totalNumber: number;
  daily: string;
  allTime: string;
  capital: string;
  budget: string;
  positionsValue: string;
  budgetUsedPct: number;
  profitFactor: string | null;
  pnlPercent: number;
  freeCash: string;
  activeBots: number;
  openPositions: number;
  positionAssets: Asset[];
  bots: BotSummary[];
}

export function buildCommandBotsSummary(
  allBots: readonly BotSummary[],
  positions: readonly BotPosition[],
): CommandBotsSummary {
  const invested = sumUsd(positions.map((position) => position.costBasisUsd));
  const currentValue = sumUsd(
    positions.map((position) => position.valueUsd ?? position.costBasisUsd),
  );
  const pnlValues = positions
    .map((position) => position.unrealizedPnlUsd)
    .filter((value): value is string => value !== null);
  const positive = sumUsd(pnlValues.filter((value) => Number(value) > 0));
  const negative = sumUsd(
    pnlValues
      .filter((value) => Number(value) < 0)
      .map((value) => new Decimal(value).abs().toFixed(2)),
  );
  const total = new Decimal(positive).minus(negative).toFixed(2);
  const totalNumber = Number(total);
  const pnlPercent = new Decimal(invested).gt(0)
    ? new Decimal(total).div(invested).mul(100).toNumber()
    : 0;
  const activeBots = allBots.filter((bot) => bot.status === 'running').length;
  const freeCash = sumUsd(allBots.map((bot) => bot.cashUsd));
  const daily = allBots
    .reduce((sum, bot) => sum.plus(bot.todayStats.plUsd), new Decimal(0))
    .toFixed(2);
  const allTime = sumUsd(allBots.map((bot) => bot.stats.totalPnlUsd));
  const capital = sumUsd(allBots.map((bot) => bot.stats.equityUsd));
  const budget = sumUsd(allBots.map((bot) => bot.stats.budgetUsd));
  const positionsValue = sumUsd(allBots.map((bot) => bot.stats.positionsValueUsd));
  const grossProfit = sumUsd(allBots.map((bot) => bot.stats.grossProfitUsd));
  const grossLoss = sumUsd(allBots.map((bot) => bot.stats.grossLossUsd));
  const profitFactor = new Decimal(grossLoss).gt(0)
    ? new Decimal(grossProfit).div(grossLoss).toFixed(2)
    : null;
  const budgetUsedPct = new Decimal(budget).gt(0)
    ? Decimal.min(100, new Decimal(positionsValue).div(budget).mul(100)).toNumber()
    : 0;
  const assetIds = new Set<string>();
  const positionAssets: Asset[] = [];
  for (const position of positions) {
    if (assetIds.has(position.asset.id)) continue;
    assetIds.add(position.asset.id);
    positionAssets.push(position.asset);
  }

  return {
    invested,
    currentValue,
    positive,
    negative,
    total,
    totalNumber,
    daily,
    allTime,
    capital,
    budget,
    positionsValue,
    budgetUsedPct,
    profitFactor,
    pnlPercent,
    freeCash,
    activeBots,
    openPositions: positions.length,
    positionAssets,
    bots: [...allBots],
  };
}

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
