import { TokenIcon } from '@/components/token-icon';
import { Badge } from '@/components/ui/badge';
import {
  formatDate,
  formatPct,
  formatPrice,
  formatSignedUsdTight,
  formatUsdTight,
  pnlTone,
} from '@/lib/format';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { Decimal } from 'decimal.js';
import type { TradeGroupDetail } from '@nexter/contracts';

export function TradeSummary({
  trade,
  currentPrice,
}: {
  trade: TradeGroupDetail;
  currentPrice: string | null | undefined;
}) {
  const group = trade.group;
  const originalAmount =
    trade.lots.reduce((total, lot) => total.plus(lot.amount), new Decimal(0)) || new Decimal(0);
  const buyPrice = originalAmount.gt(0) ? new Decimal(group.buyUsd).div(originalAmount) : null;
  const pnl = group.totalPnlUsd;
  const pnlValue = pnl ? Number(pnl) : 0;
  const surface =
    pnlValue > 0
      ? 'tone-surface tone-surface-emerald border-emerald-200'
      : pnlValue < 0
        ? 'tone-surface tone-surface-rose border-rose-200'
        : 'border-zinc-200 bg-zinc-50';

  return (
    <div className={`rounded-2xl border p-3.5 ${surface}`}>
      <div className="mb-2 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
        Текущая сделка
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
              <Badge tone={group.status === 'closed' ? 'neutral' : 'info'}>
                {group.status === 'closed'
                  ? 'Закрыта'
                  : group.status === 'partial'
                    ? 'Частично'
                    : 'Открыта'}
              </Badge>
              <span className="text-[11px] text-zinc-500">
                Открыта {formatDate(group.openedAt)} · {group.holdingDays} дн.
              </span>
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {group.asset.name} · {group.asset.chainCode.toUpperCase()}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Результат сделки
          </div>
          <div className={`font-mono text-2xl font-semibold tracking-tight ${pnlTone(pnl)}`}>
            {pnl ? formatSignedUsdTight(pnl) : '—'}
          </div>
          <div className={`text-[11px] font-medium ${pnlTone(group.returnPct)}`}>
            {group.returnPct ? formatPct(group.returnPct) : '—'}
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
            {formatTokenAmountForPrice(group.remainingAmount, currentPrice ?? null)}{' '}
            {group.asset.symbol}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Инвестиции
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            <span>
              {formatUsdTight(
                group.status === 'closed' ? group.buyUsd : group.remainingCostBasisUsd,
              )}
            </span>
            {group.status !== 'closed' ? (
              <span className="font-sans text-[10px] font-normal text-zinc-500">
                всего {formatUsdTight(group.buyUsd)}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500">
        <span>
          Реализовано{' '}
          <span className={pnlTone(group.realizedPnlUsd)}>
            {formatSignedUsdTight(group.realizedPnlUsd)}
          </span>
          {' · '}В остатке{' '}
          <span className={pnlTone(group.unrealizedPnlUsd)}>
            {group.unrealizedPnlUsd ? formatSignedUsdTight(group.unrealizedPnlUsd) : '—'}
          </span>
        </span>
      </div>
    </div>
  );
}
