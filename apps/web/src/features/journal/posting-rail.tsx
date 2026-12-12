import { useState } from 'react';
import { Decimal } from 'decimal.js';
import type { Account, Asset, Posting } from '@nexter/contracts';
import { formatTokenAmountCompact, formatUsd } from '@/lib/format';
import { cn } from '@/lib/utils';

function signedAmount(posting: Posting): string {
  const amount = formatTokenAmountCompact(posting.amount);
  return new Decimal(posting.amount).gt(0) ? `+${amount}` : amount;
}

export function PostingRail({
  postings,
  accounts,
  assets,
}: {
  postings: Posting[];
  accounts: Map<string, Account>;
  assets: Map<string, Asset>;
}) {
  const visible = postings.filter((posting) => !new Decimal(posting.amount).isZero());
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (visible.length === 0) {
    return <p className="text-sm text-zinc-500">Проводок нет.</p>;
  }

  const active = activeIndex === null ? null : visible[Math.min(activeIndex, visible.length - 1)];
  const activeAsset = active ? assets.get(active.assetId) : undefined;
  const activeAccount = active ? accounts.get(active.accountId) : undefined;

  return (
    <div
      className="space-y-3"
      onMouseLeave={() => setActiveIndex(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setActiveIndex(null);
        }
      }}
    >
      <div className="overflow-x-auto pb-1">
        <div className="relative flex min-w-max items-start gap-5 px-2">
          <span aria-hidden className="absolute left-2 right-2 top-[7px] h-px bg-zinc-200" />
          {visible.map((posting, index) => {
            const asset = assets.get(posting.assetId);
            const positive = new Decimal(posting.amount).gt(0);
            const label = [
              accounts.get(posting.accountId)?.name ?? 'Счёт',
              asset?.symbol ?? 'актив',
              `${signedAmount(posting)} ${asset?.symbol ?? ''}`.trim(),
              formatUsd(posting.usdValue),
            ].join(', ');
            return (
              <button
                key={posting.id}
                type="button"
                aria-label={label}
                aria-pressed={
                  activeIndex !== null && index === Math.min(activeIndex, visible.length - 1)
                }
                onMouseEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={() => setActiveIndex(index)}
                className="relative z-10 flex w-16 flex-col items-center gap-1 rounded-lg py-0.5 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--positive)]"
              >
                <span
                  className={cn(
                    'h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm',
                    positive ? 'bg-positive' : 'bg-negative',
                    activeIndex !== null &&
                      index === Math.min(activeIndex, visible.length - 1) &&
                      'ring-2 ring-zinc-300 ring-offset-1',
                  )}
                />
                <span className="max-w-full truncate text-[10px] text-zinc-500">
                  {asset?.symbol ?? '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs">
        {active && activeAsset && activeAccount ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-medium text-zinc-800">{activeAccount.name}</div>
              <div className="text-[11px] text-zinc-500">
                {activeAccount.type} · {activeAsset.symbol} · {activeAsset.name}
              </div>
            </div>
            <div className="text-right">
              <div
                className={cn(
                  'font-mono font-medium',
                  new Decimal(active.amount).gt(0) ? 'text-positive' : 'text-negative',
                )}
              >
                {signedAmount(active)} {activeAsset.symbol}
              </div>
              <div className="text-[11px] text-zinc-500">{formatUsd(active.usdValue)}</div>
            </div>
          </div>
        ) : (
          <span className="text-zinc-500">Наведите на точку, чтобы увидеть проводку.</span>
        )}
      </div>
    </div>
  );
}
