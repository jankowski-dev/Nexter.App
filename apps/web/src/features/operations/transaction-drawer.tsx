import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchSwapOrders, fetchTradeGroup } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDateTime,
  formatPct,
  formatSignedUsd,
  formatTokenAmountCompact,
  formatUsd,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import type { Account, Asset, Transaction } from '@nexter/contracts';
import type { ReactNode } from 'react';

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

function bpsPercent(value: number | null): string {
  return value === null ? '—' : `${(value / 100).toFixed(2)}%`;
}

function explorerUrl(chain: string, hash: string): string {
  return chain === 'ethereum'
    ? `https://etherscan.io/tx/${hash}`
    : `https://bscscan.com/tx/${hash}`;
}

function durationLabel(start: string | null, end: string | null): string {
  if (!start || !end) return '—';
  const seconds = Math.max(
    0,
    Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000),
  );
  if (seconds < 60) return `${seconds} сек`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} мин ${seconds % 60} сек`;
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 py-2 text-xs last:border-0">
      <span className="text-zinc-500">{label}</span>
      <span className="min-w-0 max-w-[70%] break-words text-right font-mono text-zinc-800">
        {value}
      </span>
    </div>
  );
}

export function TransactionDrawer({
  transaction,
  accounts,
  assets,
  onClose,
  onOpenTrade,
}: {
  transaction: Transaction;
  accounts: Map<string, Account>;
  assets: Map<string, Asset>;
  onClose: () => void;
  onOpenTrade: (groupId: string) => void;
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

  const title = `${subtypeLabels[transaction.subtype] ?? typeLabels[transaction.type] ?? 'Операция'}`;
  const postings = transaction.postings.filter((posting) => posting.amount !== '0');

  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      description={formatDateTime(transaction.occurredAt)}
      size="lg"
    >
      <div className="space-y-5">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Проводки</div>
          <div className="mt-2 space-y-1.5">
            {postings.map((posting) => {
              const asset = assets.get(posting.assetId);
              const account = accounts.get(posting.accountId);
              const positive = Number(posting.amount) > 0;
              return (
                <div
                  key={posting.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-800">
                      {account?.name ?? 'Счёт'} · {asset?.symbol ?? 'актив'}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {account?.type ?? 'account'} · {formatUsd(posting.usdValue)}
                    </div>
                  </div>
                  <div
                    className={`font-mono text-sm font-medium ${positive ? 'text-sky-600' : 'text-rose-600'}`}
                  >
                    {positive ? '+' : ''}
                    {formatTokenAmountCompact(posting.amount)} {asset?.symbol ?? ''}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Детали</div>
          <div className="mt-1">
            <Row label="Тип" value={typeLabels[transaction.type] ?? transaction.type} />
            <Row label="Подтип" value={subtypeLabels[transaction.subtype] ?? transaction.subtype} />
            <Row label="Источник" value={transaction.source} />
            <Row label="Комиссии" value={formatUsd(transaction.feesUsd)} />
            {transaction.sourceId ? <Row label="Source ID" value={transaction.sourceId} /> : null}
            {transaction.notes ? <Row label="Заметка" value={transaction.notes} /> : null}
          </div>
        </div>

        {tradeGroupId ? (
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Сделка</div>
            {tradeGroup.isPending ? <LoadingRows rows={2} /> : null}
            {tradeGroup.isError ? (
              <ErrorState
                message={toRussianError(tradeGroup.error, 'Не удалось загрузить сделку')}
                onRetry={() => void tradeGroup.refetch()}
              />
            ) : null}
            {tradeGroup.data ? (
              <div className="mt-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-zinc-900">
                      {tradeGroup.data.group.asset.symbol}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {tradeGroup.data.group.asset.name}
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`font-mono text-lg font-semibold ${pnlTone(
                        tradeGroup.data.group.totalPnlUsd,
                      )}`}
                    >
                      {tradeGroup.data.group.totalPnlUsd
                        ? formatSignedUsd(tradeGroup.data.group.totalPnlUsd)
                        : '—'}
                    </div>
                    {tradeGroup.data.group.returnPct ? (
                      <div className={`text-[11px] ${pnlTone(tradeGroup.data.group.returnPct)}`}>
                        {formatPct(tradeGroup.data.group.returnPct)}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-zinc-600">
                  <span>
                    Изначально:{' '}
                    <span className="font-mono text-zinc-800">
                      {formatTokenAmountCompact(tradeGroup.data.group.initialAmount)}{' '}
                      {tradeGroup.data.group.asset.symbol}
                    </span>
                  </span>
                  <span>
                    Инвестиции:{' '}
                    <span className="font-mono text-zinc-800">
                      {formatUsd(tradeGroup.data.group.buyUsd)}
                    </span>
                  </span>
                  <span>
                    Открыта:{' '}
                    <span className="text-zinc-800">
                      {formatDateTime(tradeGroup.data.group.openedAt)}
                    </span>
                  </span>
                  <span>
                    Закрыта:{' '}
                    <span className="text-zinc-800">
                      {tradeGroup.data.group.closedAt
                        ? formatDateTime(tradeGroup.data.group.closedAt)
                        : '—'}
                    </span>
                  </span>
                </div>
                <Button
                  variant="secondary"
                  className="mt-3 h-8 px-3 text-xs"
                  onClick={() => onOpenTrade(tradeGroup.data.group.id)}
                >
                  Открыть сделку
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {swapOrder ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Исполнение свопа
              </div>
              <Badge tone={swapOrder.status === 'CONFIRMED' ? 'info' : 'neutral'}>
                {swapOrder.status}
              </Badge>
            </div>
            <div className="mt-1">
              <Row label="Сеть" value={swapOrder.chain} />
              <Row
                label="Пара"
                value={`${formatTokenAmountCompact(swapOrder.amountIn)} ${swapOrder.tokenIn.symbol} → ${formatTokenAmountCompact(swapOrder.amountOut)} ${swapOrder.tokenOut.symbol}`}
              />
              <Row
                label="Исполнено"
                value={`${formatTokenAmountCompact(swapOrder.executedAmountIn ?? swapOrder.amountIn)} ${swapOrder.tokenIn.symbol} → ${formatTokenAmountCompact(swapOrder.executedAmountOut ?? swapOrder.amountOut)} ${swapOrder.tokenOut.symbol}`}
              />
              <Row
                label="Минимум на выходе"
                value={`${formatTokenAmountCompact(swapOrder.minOut)} ${swapOrder.tokenOut.symbol}`}
              />
              <Row label="Slippage" value={bpsPercent(swapOrder.slippageBps)} />
              <Row label="Price impact" value={bpsPercent(swapOrder.priceImpactBps)} />
              <Row label="Маршрут" value={swapOrder.routeId ?? '—'} />
              <Row label="Газ" value={formatUsd(swapOrder.gasUsd ?? '0')} />
              <Row label="Network fee" value={formatUsd(swapOrder.networkFeeUsd ?? '0')} />
              <Row label="Кошелёк" value={swapOrder.walletAddress ?? '—'} />
              <Row
                label="Блок"
                value={swapOrder.blockNumber ?? swapOrder.builtBlockNumber ?? '—'}
              />
              <Row label="Подтверждения" value={String(swapOrder.confirmations)} />
              <Row
                label="Длительность"
                value={durationLabel(
                  swapOrder.submittedAt ?? swapOrder.builtAt,
                  swapOrder.confirmedAt,
                )}
              />
              <Row
                label="Tx hash"
                value={
                  swapOrder.txHash ? (
                    <a
                      href={explorerUrl(swapOrder.chain, swapOrder.txHash)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-sky-600 underline-offset-2 hover:underline"
                    >
                      {swapOrder.txHash}
                    </a>
                  ) : (
                    '—'
                  )
                }
              />
            </div>
          </div>
        ) : null}

        {(transaction.source === 'kyberswap' || transaction.source === 'onchain') &&
        swapOrders.isPending ? (
          <LoadingRows rows={2} />
        ) : null}
      </div>
    </Drawer>
  );
}
