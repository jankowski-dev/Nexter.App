import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchTradeGroup } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatPct,
  formatSignedUsd,
  formatTokenAmountCompact,
  formatUsd,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import type { Account, Transaction } from '@nexter/contracts';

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

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 p-2.5">
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-zinc-800">
        {value}
      </div>
    </div>
  );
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
  onClose,
}: {
  groupId: string;
  accounts: Map<string, Account>;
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

          <div className="grid grid-cols-3 gap-2">
            <InfoCard label="Открыта" value={formatDate(group.openedAt)} />
            <InfoCard label="Закрыта" value={group.closedAt ? formatDate(group.closedAt) : '—'} />
            <InfoCard label="В работе" value={`${group.holdingDays} дн.`} />
            <InfoCard
              label="Стоп / тейк"
              value={`${group.stopLossPct ? `${group.stopLossPct}%` : '—'} / ${group.takeProfitPct ? `${group.takeProfitPct}%` : '—'}`}
            />
            <InfoCard label="Покупок" value={String(counts?.buys ?? 0)} />
            <InfoCard label="Продаж" value={String(counts?.sells ?? 0)} />
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
