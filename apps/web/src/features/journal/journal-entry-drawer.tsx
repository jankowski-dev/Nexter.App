import { Drawer } from '@/components/ui/drawer';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchSwapOrders, fetchTradeGroup } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatTokenAmountCompact, formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import type { Account, Asset, Transaction } from '@nexter/contracts';
import { PostingRail } from './posting-rail';

const typeLabels: Record<string, string> = {
  trade: 'Сделка',
  transfer: 'Перевод',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  fee: 'Сбор',
  income: 'Доход',
  adjustment: 'Корректировка',
};

const subtypeLabels: Record<string, string> = {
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

const sourceLabels: Record<string, string> = {
  manual: 'Ручной учёт',
  kyberswap: 'KyberSwap',
  onchain: 'On-chain',
  notion: 'Импорт Notion',
  system: 'Системная операция',
};

function toneFor(transaction: Transaction): 'primary' | 'success' | 'danger' | 'warning' {
  if (transaction.subtype === 'deposit' || transaction.subtype === 'buy') return 'success';
  if (transaction.subtype === 'withdrawal' || transaction.subtype === 'sell') return 'danger';
  if (transaction.subtype === 'adjustment' || transaction.subtype === 'fee') return 'warning';
  return 'primary';
}

function toneClass(tone: 'primary' | 'success' | 'danger' | 'warning'): string {
  return tone === 'success'
    ? 'je-tone--success'
    : tone === 'danger'
      ? 'je-tone--danger'
      : tone === 'warning'
        ? 'je-tone--warning'
        : 'je-tone--primary';
}

function bpsPercent(value: number | null): string {
  return value === null ? '—' : `${(value / 100).toFixed(2)}%`;
}

function explorerUrl(chain: string, hash: string): string {
  return chain === 'ethereum'
    ? `https://etherscan.io/tx/${hash}`
    : `https://bscscan.com/tx/${hash}`;
}

export function durationLabel(start: string | null, end: string | null): string {
  if (!start || !end) return '—';
  const seconds = Math.max(
    0,
    Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000),
  );
  if (seconds < 60) return `${seconds} сек`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} мин ${seconds % 60} сек`;
}

function InfoCard({
  label,
  value,
  mono = false,
  wide = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={`je-info-card${wide ? ' je-info-card--wide' : ''}`}>
      <span>{label}</span>
      <b className={mono ? 'je-mono' : undefined}>{value}</b>
    </div>
  );
}

function SwapMetric({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="je-metric">
      <span>{label}</span>
      <b className={mono ? 'je-mono' : undefined}>{value}</b>
    </div>
  );
}

export function JournalEntryDrawer({
  transaction,
  accounts,
  assets,
  onClose,
  onOpenOrder,
}: {
  transaction: Transaction;
  accounts: Map<string, Account>;
  assets: Map<string, Asset>;
  onClose: () => void;
  onOpenOrder: (groupId: string) => void;
}) {
  const tradeGroupId = transaction.tradeGroupId;
  const tradeGroup = useQuery({
    queryKey: ['trade-group-detail', tradeGroupId],
    queryFn: () => fetchTradeGroup(tradeGroupId as string),
    enabled: Boolean(tradeGroupId),
    staleTime: 30_000,
  });
  const swapOrders = useQuery({
    queryKey: ['operation-swap-orders'],
    queryFn: () => fetchSwapOrders({ limit: 100 }),
    enabled: transaction.source === 'kyberswap' || transaction.source === 'onchain',
    staleTime: 30_000,
  });
  const swapOrder = (swapOrders.data?.data ?? []).find(
    (order) =>
      order.accountingTransactionId === transaction.id ||
      (transaction.sourceId !== null && order.txHash === transaction.sourceId),
  );

  const title = subtypeLabels[transaction.subtype] ?? typeLabels[transaction.type] ?? 'Операция';
  const typeLabel = typeLabels[transaction.type] ?? transaction.type;
  const subtypeLabel = subtypeLabels[transaction.subtype] ?? transaction.subtype;
  const sourceLabel = sourceLabels[transaction.source] ?? transaction.source;
  const tone = toneFor(transaction);
  const turnover = transaction.postings.reduce(
    (total, posting) =>
      new Decimal(posting.usdValue).gt(0) ? total.plus(posting.usdValue) : total,
    new Decimal(0),
  );
  const isOnChainSource = transaction.source === 'kyberswap' || transaction.source === 'onchain';

  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      size="lg"
      panelClassName="journal-entry-drawer"
      headerClassName="je-header"
      bodyClassName="je-body"
      headerStart={
        <div className="je-head-info">
          <span className={`je-head-icon ${toneClass(tone)}`}>
            <JeTypeIcon transaction={transaction} />
          </span>
          <div className="je-head-text">
            <h2 className="je-title">{title}</h2>
            <p className="je-subtitle">
              {formatDateTime(transaction.occurredAt)} · {sourceLabel}
            </p>
          </div>
        </div>
      }
    >
      <div className="je-content">
        <section className={`je-hero ${toneClass(tone)}`} aria-label="Сумма операции">
          <div>
            <span className="je-hero-label">Сумма проводок</span>
            <div className="je-hero-value">{formatUsd(turnover.toFixed(2))}</div>
            <div className="je-hero-meta">
              {transaction.postings.length} проводок · комиссии {formatUsd(transaction.feesUsd)}
            </div>
          </div>
          <div className="je-hero-chips">
            <span className="je-chip je-chip--strong">{typeLabel}</span>
            {subtypeLabel !== typeLabel ? <span className="je-chip">{subtypeLabel}</span> : null}
          </div>
        </section>

        <section className="je-section">
          <div className="je-section-head">
            <h3>Проводки</h3>
            <span>Наведите на точку, чтобы увидеть счёт и сумму</span>
          </div>
          <div className="je-card je-postings-card">
            <PostingRail postings={transaction.postings} accounts={accounts} assets={assets} />
          </div>
        </section>

        <section className="je-section">
          <div className="je-section-head">
            <h3>Детали операции</h3>
          </div>
          <div className="je-info-grid">
            <InfoCard label="Тип" value={typeLabel} />
            <InfoCard label="Подтип" value={subtypeLabel} />
            <InfoCard label="Источник" value={sourceLabel} />
            <InfoCard label="Комиссии" value={formatUsd(transaction.feesUsd)} />
            <InfoCard label="Дата и время" value={formatDateTime(transaction.occurredAt)} />
            {transaction.notes ? <InfoCard label="Заметка" value={transaction.notes} wide /> : null}
          </div>
        </section>

        {tradeGroupId ? (
          <section className="je-section">
            <div className="je-section-head">
              <h3>Сделка</h3>
            </div>
            <div className="je-linked">
              <span className="je-linked-icon">
                <JeIcon name="trade" />
              </span>
              <div className="je-linked-main">
                <b>{tradeGroup.data?.group.asset.symbol ?? 'Ордер'}</b>
                <span>
                  {tradeGroup.data
                    ? `${tradeGroup.data.group.asset.name} · ${tradeGroup.data.group.asset.chainCode}`
                    : 'Связанная сделка в журнале'}
                </span>
              </div>
              <button type="button" className="je-action" onClick={() => onOpenOrder(tradeGroupId)}>
                Открыть ордер
              </button>
            </div>
          </section>
        ) : null}

        {tradeGroup.isError ? (
          <ErrorState
            message={toRussianError(tradeGroup.error, 'Не удалось загрузить сделку')}
            onRetry={() => void tradeGroup.refetch()}
          />
        ) : null}

        {isOnChainSource && swapOrders.isPending ? <LoadingRows rows={2} /> : null}

        {isOnChainSource && swapOrder ? (
          <section className="je-section">
            <div className="je-section-head">
              <h3>Исполнение свопа</h3>
              <span className="je-chain-badge">{swapOrder.chain}</span>
            </div>
            <div className="je-card je-swap-card">
              <div className="je-swap-pair">
                <span className="je-swap-side">
                  <b>
                    {formatTokenAmountCompact(swapOrder.executedAmountIn ?? swapOrder.amountIn)}{' '}
                    {swapOrder.tokenIn.symbol}
                  </b>
                  <small>Списано</small>
                </span>
                <span className="je-swap-arrow" aria-hidden="true">
                  →
                </span>
                <span className="je-swap-side je-swap-side--right">
                  <b>
                    {formatTokenAmountCompact(swapOrder.executedAmountOut ?? swapOrder.amountOut)}{' '}
                    {swapOrder.tokenOut.symbol}
                  </b>
                  <small>Получено</small>
                </span>
              </div>
              <div className="je-metrics-grid">
                <SwapMetric
                  label="Пара"
                  value={`${formatTokenAmountCompact(swapOrder.amountIn)} ${swapOrder.tokenIn.symbol} → ${formatTokenAmountCompact(swapOrder.amountOut)} ${swapOrder.tokenOut.symbol}`}
                  mono
                />
                <SwapMetric
                  label="Минимум на выходе"
                  value={`${formatTokenAmountCompact(swapOrder.minOut)} ${swapOrder.tokenOut.symbol}`}
                  mono
                />
                <SwapMetric label="Slippage" value={bpsPercent(swapOrder.slippageBps)} mono />
                <SwapMetric
                  label="Price impact"
                  value={bpsPercent(swapOrder.priceImpactBps)}
                  mono
                />
                <SwapMetric label="Газ" value={formatUsd(swapOrder.gasUsd ?? '0')} mono />
                <SwapMetric
                  label="Network fee"
                  value={formatUsd(swapOrder.networkFeeUsd ?? '0')}
                  mono
                />
                <SwapMetric
                  label="Блок"
                  value={String(swapOrder.blockNumber ?? swapOrder.builtBlockNumber ?? '—')}
                  mono
                />
                <SwapMetric label="Подтверждения" value={String(swapOrder.confirmations)} mono />
                <SwapMetric
                  label="Длительность"
                  value={durationLabel(
                    swapOrder.submittedAt ?? swapOrder.builtAt,
                    swapOrder.confirmedAt,
                  )}
                />
              </div>
              <div className="je-swap-tech">
                <div className="je-tech-row">
                  <span>Маршрут</span>
                  <code>{swapOrder.routeId ?? '—'}</code>
                </div>
                <div className="je-tech-row">
                  <span>Кошелёк</span>
                  <code title={swapOrder.walletAddress ?? undefined}>
                    {swapOrder.walletAddress ?? '—'}
                  </code>
                </div>
                <div className="je-tech-row">
                  <span>Tx hash</span>
                  {swapOrder.txHash ? (
                    <a
                      href={explorerUrl(swapOrder.chain, swapOrder.txHash)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="je-tx-link"
                      title={swapOrder.txHash}
                    >
                      <code>{swapOrder.txHash}</code>
                      <span>Открыть в explorer ↗</span>
                    </a>
                  ) : (
                    <code>—</code>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {isOnChainSource && swapOrders.isError ? (
          <ErrorState
            message={toRussianError(swapOrders.error, 'Не удалось загрузить данные свопа')}
            onRetry={() => void swapOrders.refetch()}
          />
        ) : null}
      </div>
    </Drawer>
  );
}

function JeIcon({ name }: { name: 'trade' | 'swap' | 'deposit' | 'withdraw' | 'adjust' }) {
  if (name === 'trade') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="je-svg">
        <path
          d="M4 19V5m0 14h16M7.5 15l3.5-4 3 2.5L18.5 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (name === 'swap') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="je-svg">
        <path
          d="M4 8h13m0 0-3-3m3 3-3 3M20 16H7m0 0 3 3m-3-3 3-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (name === 'deposit') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="je-svg">
        <path
          d="M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5M4 20h16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (name === 'withdraw') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="je-svg">
        <path
          d="M12 20V8m0 0 4.5 4.5M12 8l-4.5 4.5M4 4h16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="je-svg">
      <path
        d="M12 4v16M7 8h7.5a3 3 0 0 1 0 6H7m0 0h8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function JeTypeIcon({ transaction }: { transaction: Transaction }) {
  if (transaction.subtype === 'swap' || transaction.type === 'transfer')
    return <JeIcon name="swap" />;
  if (transaction.subtype === 'deposit') return <JeIcon name="deposit" />;
  if (transaction.subtype === 'withdrawal') return <JeIcon name="withdraw" />;
  if (transaction.type === 'trade') return <JeIcon name="trade" />;
  return <JeIcon name="adjust" />;
}
