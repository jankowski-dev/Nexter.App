import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchSwapOrders, fetchTradeGroup } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatTokenAmountCompact, formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import type { Account, Asset, Transaction } from '@nexter/contracts';
import type { ReactNode } from 'react';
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

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-100 py-2 text-xs last:border-0">
      <span className="text-zinc-500">{label}</span>
      <span className="min-w-0 max-w-[70%] break-words text-right font-mono text-zinc-800">
        {value}
      </span>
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
          <div className="mt-2">
            <PostingRail postings={transaction.postings} accounts={accounts} assets={assets} />
          </div>
        </div>

        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Детали</div>
          <div className="mt-1">
            <DetailRow label="Тип" value={typeLabels[transaction.type] ?? transaction.type} />
            <DetailRow
              label="Подтип"
              value={subtypeLabels[transaction.subtype] ?? transaction.subtype}
            />
            <DetailRow label="Дата и время" value={formatDateTime(transaction.occurredAt)} />
            <DetailRow label="Источник" value={transaction.source} />
            <DetailRow label="Комиссии" value={formatUsd(transaction.feesUsd)} />
            {transaction.notes ? <DetailRow label="Заметка" value={transaction.notes} /> : null}
            {tradeGroupId ? (
              <DetailRow
                label="Сделка"
                value={
                  <span className="inline-flex flex-wrap items-center justify-end gap-2">
                    {tradeGroup.data ? (
                      <span className="text-zinc-700">{tradeGroup.data.group.asset.symbol}</span>
                    ) : null}
                    <Button
                      variant="secondary"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => onOpenOrder(tradeGroupId)}
                    >
                      Открыть ордер
                    </Button>
                  </span>
                }
              />
            ) : null}
            {swapOrder ? (
              <>
                <DetailRow label="Сеть" value={swapOrder.chain} />
                <DetailRow
                  label="Пара"
                  value={`${formatTokenAmountCompact(swapOrder.amountIn)} ${swapOrder.tokenIn.symbol} → ${formatTokenAmountCompact(swapOrder.amountOut)} ${swapOrder.tokenOut.symbol}`}
                />
                <DetailRow
                  label="Исполнено"
                  value={`${formatTokenAmountCompact(swapOrder.executedAmountIn ?? swapOrder.amountIn)} ${swapOrder.tokenIn.symbol} → ${formatTokenAmountCompact(swapOrder.executedAmountOut ?? swapOrder.amountOut)} ${swapOrder.tokenOut.symbol}`}
                />
                <DetailRow
                  label="Минимум на выходе"
                  value={`${formatTokenAmountCompact(swapOrder.minOut)} ${swapOrder.tokenOut.symbol}`}
                />
                <DetailRow label="Slippage" value={bpsPercent(swapOrder.slippageBps)} />
                <DetailRow label="Price impact" value={bpsPercent(swapOrder.priceImpactBps)} />
                <DetailRow label="Маршрут" value={swapOrder.routeId ?? '—'} />
                <DetailRow label="Газ" value={formatUsd(swapOrder.gasUsd ?? '0')} />
                <DetailRow label="Network fee" value={formatUsd(swapOrder.networkFeeUsd ?? '0')} />
                <DetailRow label="Кошелёк" value={swapOrder.walletAddress ?? '—'} />
                <DetailRow
                  label="Блок"
                  value={swapOrder.blockNumber ?? swapOrder.builtBlockNumber ?? '—'}
                />
                <DetailRow label="Подтверждения" value={String(swapOrder.confirmations)} />
                <DetailRow
                  label="Длительность"
                  value={durationLabel(
                    swapOrder.submittedAt ?? swapOrder.builtAt,
                    swapOrder.confirmedAt,
                  )}
                />
                <DetailRow
                  label="Tx hash"
                  value={
                    swapOrder.txHash ? (
                      <a
                        href={explorerUrl(swapOrder.chain, swapOrder.txHash)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-positive underline-offset-2 hover:underline"
                      >
                        {swapOrder.txHash}
                      </a>
                    ) : (
                      '—'
                    )
                  }
                />
              </>
            ) : null}
          </div>
          {(transaction.source === 'kyberswap' || transaction.source === 'onchain') &&
          swapOrders.isPending ? (
            <LoadingRows rows={2} />
          ) : null}
          {tradeGroup.isError ? (
            <ErrorState
              message={toRussianError(tradeGroup.error, 'Не удалось загрузить сделку')}
              onRetry={() => void tradeGroup.refetch()}
            />
          ) : null}
        </div>
      </div>
    </Drawer>
  );
}
