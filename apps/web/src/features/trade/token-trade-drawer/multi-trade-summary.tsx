import { TokenIcon } from '@/components/token-icon';
import { Badge } from '@/components/ui/badge';
import {
  formatPct,
  formatPrice,
  formatSignedUsdTight,
  formatUsdTight,
  pnlTone,
} from '@/lib/format';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { Decimal } from 'decimal.js';
import type { TradeGroupDetail } from '@nexter/contracts';

export function MultiTradeSummary({
  trades,
  currentPrice,
}: {
  trades: TradeGroupDetail[];
  currentPrice: string | null | undefined;
}) {
  const sum = (pick: (trade: TradeGroupDetail) => string): Decimal =>
    trades.reduce((total, trade) => total.plus(pick(trade) || '0'), new Decimal(0));
  const group = trades[0].group;
  const remaining = sum((trade) => trade.group.remainingAmount);
  const remainingCost = sum((trade) => trade.group.remainingCostBasisUsd);
  const buyUsd = sum((trade) => trade.group.buyUsd);
  const realized = sum((trade) => trade.group.realizedPnlUsd);
  const hasUnrealized = trades.every((trade) => trade.group.unrealizedPnlUsd !== null);
  const unrealized = hasUnrealized ? sum((trade) => trade.group.unrealizedPnlUsd as string) : null;
  const totalPnl = unrealized === null ? null : realized.plus(unrealized);
  const returnPct = totalPnl && buyUsd.gt(0) ? totalPnl.div(buyUsd).mul(100).toFixed(2) : null;
  const originalAmount = trades.reduce(
    (total, trade) =>
      total.plus(trade.lots.reduce((lots, lot) => lots.plus(lot.amount), new Decimal(0))),
    new Decimal(0),
  );
  const buyPrice = originalAmount.gt(0) ? buyUsd.div(originalAmount) : null;
  const pnlValue = totalPnl ? Number(totalPnl) : 0;
  const surface =
    pnlValue > 0
      ? 'tone-surface tone-surface-emerald border-emerald-200'
      : pnlValue < 0
        ? 'tone-surface tone-surface-rose border-rose-200'
        : 'border-zinc-200 bg-zinc-50';

  return (
    <div className={`rounded-2xl border p-3 ${surface}`}>
      <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
        Выбранные ордера · {trades.length}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <TokenIcon
            logoUrl={group.asset.logoUrl}
            symbol={group.asset.symbol}
            className="h-10 w-10 text-[10px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-base font-semibold text-zinc-900">
                {group.asset.symbol}
              </span>
              <Badge tone="info">Выбрано: {trades.length}</Badge>
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {group.asset.name} · {group.asset.chainCode.toUpperCase()}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Суммарный результат
          </div>
          <div
            className={`font-mono text-2xl font-semibold tracking-tight ${pnlTone(totalPnl?.toString())}`}
          >
            {totalPnl ? formatSignedUsdTight(totalPnl.toFixed(2)) : '—'}
          </div>
          <div className={`text-[11px] font-medium ${pnlTone(returnPct)}`}>
            {returnPct ? formatPct(returnPct) : '—'}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Курс покупки
          </div>
          <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {buyPrice ? formatPrice(buyPrice.toFixed(12)) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Текущий курс
          </div>
          <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatPrice(currentPrice)}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Токены
          </div>
          <div className="mt-0.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatTokenAmountForPrice(remaining.toString(), currentPrice ?? null)}{' '}
            {group.asset.symbol}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Инвестиции
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            <span>{formatUsdTight(remainingCost.toFixed(2))}</span>
            <span className="font-sans text-[10px] font-normal text-zinc-500">
              всего {formatUsdTight(buyUsd.toFixed(2))}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500">
        <span>
          Реализовано{' '}
          <span className={pnlTone(realized.toString())}>
            {formatSignedUsdTight(realized.toFixed(2))}
          </span>
          {' · '}В остатке{' '}
          <span className={pnlTone(unrealized?.toString())}>
            {unrealized ? formatSignedUsdTight(unrealized.toFixed(2)) : '—'}
          </span>
        </span>
        <span>{trades.length} сделок закроются одной продажей</span>
      </div>
    </div>
  );
}
