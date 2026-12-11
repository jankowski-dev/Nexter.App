import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchTradeGroup } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatDateTime,
  formatPct,
  formatSignedUsd,
  formatTokenAmountCompact,
  formatUsd,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import type { Account, Asset, Transaction } from '@nexter/contracts';

export function countOrderLegs(
  legs: ReadonlyArray<Pick<Transaction, 'subtype' | 'postings'>>,
  assetId: string,
  accounts?: Map<string, { type: string }>,
): { buys: number; sells: number } {
  let buys = 0;
  let sells = 0;

  for (const leg of legs) {
    const amount = leg.postings
      .filter(
        (posting) =>
          posting.assetId === assetId &&
          (!accounts || accounts.get(posting.accountId)?.type === 'wallet'),
      )
      .reduce((total, posting) => total.plus(posting.amount), new Decimal(0));

    if (amount.gt(0)) buys += 1;
    else if (amount.lt(0)) sells += 1;
  }

  return { buys, sells };
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[10px] text-zinc-500">{label}</div>
      <div
        className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${tone ?? 'text-zinc-800'}`}
      >
        {value}
      </div>
    </div>
  );
}

const statusLabels: Record<string, string> = {
  open: 'Открыта',
  partial: 'Частично',
  closed: 'Закрыта',
  reserve: 'Резерв',
  for_sale: 'В продажу',
};

export function TradeGroupDrawer({
  groupId,
  accounts,
  assets,
  onClose,
}: {
  groupId: string;
  accounts: Map<string, Account>;
  assets: Map<string, Asset>;
  onClose: () => void;
}) {
  const detail = useQuery({
    queryKey: ['trade-group-detail', groupId],
    queryFn: () => fetchTradeGroup(groupId),
    staleTime: 30_000,
  });

  const group = detail.data?.group;
  const counts =
    group && detail.data ? countOrderLegs(detail.data.legs, group.asset.id, accounts) : null;
  const title = group ? `Ордер · ${group.asset.symbol}` : 'Ордер';

  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      description={
        group ? `${group.asset.name} · ${statusLabels[group.status] ?? group.status}` : undefined
      }
      size="lg"
    >
      {detail.isPending ? <LoadingRows rows={6} /> : null}
      {detail.isError ? (
        <ErrorState
          message={toRussianError(detail.error, 'Не удалось загрузить сделку')}
          onRetry={() => void detail.refetch()}
        />
      ) : null}
      {group ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-zinc-500">Текущий P&L</div>
                <div
                  className={`mt-1 font-mono text-3xl font-semibold tracking-tight ${pnlTone(
                    group.totalPnlUsd,
                  )}`}
                >
                  {group.totalPnlUsd ? formatSignedUsd(group.totalPnlUsd) : '—'}
                </div>
              </div>
              <div className="text-right">
                <Badge tone={group.status === 'closed' ? 'neutral' : 'info'}>
                  {statusLabels[group.status] ?? group.status}
                </Badge>
                {group.returnPct ? (
                  <div className={`mt-2 text-sm ${pnlTone(group.returnPct)}`}>
                    {formatPct(group.returnPct)}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
              <Stat
                label="Изначально токенов"
                value={`${formatTokenAmountCompact(group.initialAmount)} ${group.asset.symbol}`}
              />
              <Stat
                label="Остаток токенов"
                value={`${formatTokenAmountCompact(group.remainingAmount)} ${group.asset.symbol}`}
              />
              <Stat label="Инвестировано" value={formatUsd(group.buyUsd)} />
              <Stat label="Остаток себестоимости" value={formatUsd(group.remainingCostBasisUsd)} />
              <Stat
                label="Реализованный P&L"
                value={formatUsd(group.realizedPnlUsd)}
                tone={pnlTone(group.realizedPnlUsd)}
              />
              <Stat
                label="Нереализованный P&L"
                value={group.unrealizedPnlUsd ? formatUsd(group.unrealizedPnlUsd) : '—'}
                tone={pnlTone(group.unrealizedPnlUsd)}
              />
              <Stat label="Продано" value={formatUsd(group.sellUsd)} />
              <Stat label="Комиссии" value={formatUsd(group.gasUsd)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <div className="text-[10px] text-zinc-500">Открыта</div>
              <div className="mt-0.5 text-zinc-800">{formatDate(group.openedAt)}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Закрыта</div>
              <div className="mt-0.5 text-zinc-800">
                {group.closedAt ? formatDate(group.closedAt) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">В работе</div>
              <div className="mt-0.5 text-zinc-800">{group.holdingDays} дн.</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Стоп / тейк</div>
              <div className="mt-0.5 text-zinc-800">
                {group.stopLossPct ? `${group.stopLossPct}%` : '—'} /{' '}
                {group.takeProfitPct ? `${group.takeProfitPct}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Покупок</div>
              <div className="mt-0.5 text-zinc-800">{counts?.buys ?? 0}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Продаж</div>
              <div className="mt-0.5 text-zinc-800">{counts?.sells ?? 0}</div>
            </div>
          </div>

          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Операции сделки
            </div>
            <div className="mt-2 space-y-2">
              {detail.data?.legs.length === 0 ? (
                <p className="text-sm text-zinc-500">Операций нет.</p>
              ) : (
                detail.data?.legs.map((leg) => (
                  <div key={leg.id} className="rounded-lg border border-zinc-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-medium text-zinc-800">
                        {leg.subtype === 'buy'
                          ? 'Покупка'
                          : leg.subtype === 'sell'
                            ? 'Продажа'
                            : leg.type}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {formatDateTime(leg.occurredAt)}
                      </div>
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs text-zinc-600">
                      {leg.postings
                        .filter((posting) => posting.amount !== '0')
                        .map((posting) => {
                          const asset = assets.get(posting.assetId);
                          const account = accounts.get(posting.accountId);
                          return (
                            <div key={posting.id} className="flex flex-wrap justify-between gap-2">
                              <span>
                                {account?.name ?? 'Счёт'} · {asset?.symbol ?? 'актив'}
                              </span>
                              <span className="font-mono">
                                {formatTokenAmountCompact(posting.amount)} {asset?.symbol ?? ''} ·{' '}
                                {formatUsd(posting.usdValue)}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                    {leg.notes ? (
                      <div className="mt-1 text-[11px] text-zinc-500">{leg.notes}</div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Лоты</div>
            <div className="mt-2 space-y-1">
              {detail.data?.lots.length === 0 ? (
                <p className="text-sm text-zinc-500">Лотов нет.</p>
              ) : (
                detail.data?.lots.map((lot) => (
                  <div
                    key={lot.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-zinc-700">
                      {formatTokenAmountCompact(lot.amount)} {group.asset.symbol}
                    </span>
                    <span className="text-zinc-500">
                      остаток {formatTokenAmountCompact(lot.remainingAmount)} ·{' '}
                      {formatUsd(lot.costBasisUsd)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
