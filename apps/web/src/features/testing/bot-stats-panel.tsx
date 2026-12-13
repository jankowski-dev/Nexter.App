import { TokenIcon } from '@/components/token-icon';
import { ChevronDownIcon } from '@/components/ui/icons';
import { formatSignedUsd, formatUsd, pnlTone } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Decimal } from 'decimal.js';
import { useState } from 'react';
import type { BotStats, BotTradeSummary } from '@nexter/contracts';

const GRID =
  'grid grid-cols-[minmax(150px,1fr)_minmax(70px,1fr)_minmax(70px,1fr)_minmax(70px,1fr)_minmax(70px,1fr)_minmax(70px,1fr)] items-center gap-3';

export function tokenProfitFactor(
  row: Pick<BotTradeSummary, 'grossProfitUsd' | 'grossLossUsd'>,
): string | null {
  const loss = new Decimal(row.grossLossUsd || '0');
  if (!loss.gt(0)) return null;
  return new Decimal(row.grossProfitUsd || '0').div(loss).toFixed(2);
}

export function averageTokenProfitFactor(rows: readonly BotTradeSummary[]): string | null {
  const factors = rows
    .map((row) => tokenProfitFactor(row))
    .filter((value): value is string => value !== null);
  if (factors.length === 0) return null;
  const total = factors.reduce((sum, value) => sum.plus(value), new Decimal(0));
  return total.div(factors.length).toFixed(2);
}

export function BotStatsPanel({
  stats,
  rows,
  loading,
  error,
  onRetry,
}: {
  stats: BotStats;
  rows: readonly BotTradeSummary[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState(false);
  const averagePf = averageTokenProfitFactor(rows);

  return (
    <div className="rounded-xl bg-zinc-50 p-3.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600">
          Статистика
          <ChevronDownIcon
            className={cn(
              'h-4 w-4 shrink-0 text-zinc-400 transition-transform',
              open && 'rotate-180',
            )}
          />
        </span>
      </button>

      <div className="mt-3 overflow-x-auto">
        <div className="min-w-[620px]">
          <div
            className={cn(
              GRID,
              'px-2.5 pb-1 text-[9px] font-medium uppercase tracking-wide text-zinc-400',
            )}
          >
            <span />
            <span className="text-right">PL</span>
            <span className="text-right">Доход</span>
            <span className="text-right">Убыток</span>
            <span className="text-right">PF (средний)</span>
            <span className="text-right">Сделок</span>
          </div>

          <div className={cn(GRID, 'px-2.5 py-1.5 font-mono text-[13px] font-medium tabular-nums')}>
            <span className="font-sans text-xs font-normal text-zinc-500">Итого</span>
            <span className={cn('text-right', pnlTone(stats.realizedPnlUsd))}>
              {formatSignedUsd(stats.realizedPnlUsd)}
            </span>
            <span className="text-right text-positive">{formatUsd(stats.grossProfitUsd)}</span>
            <span className="text-right text-negative">{formatUsd(stats.grossLossUsd)}</span>
            <span className="text-right">{averagePf ?? '—'}</span>
            <span className="text-right">{stats.tradesCount}</span>
          </div>

          {open ? (
            <div className="mt-1 space-y-2">
              {loading ? (
                <p className="px-2.5 text-xs text-zinc-400">Загружаю…</p>
              ) : error ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 text-xs text-red-700">
                  <span>{error}</span>
                  <button type="button" className="text-sky-600 underline" onClick={onRetry}>
                    Повторить
                  </button>
                </div>
              ) : rows.length === 0 ? (
                <p className="px-2.5 text-xs text-zinc-400">Сделок пока нет.</p>
              ) : (
                rows.map((row) => (
                  <div
                    key={row.asset.id}
                    className={cn(
                      GRID,
                      'rounded-lg border border-zinc-200 bg-white px-2.5 py-2 font-mono text-[13px] font-medium tabular-nums',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TokenIcon
                        logoUrl={row.asset.logoUrl}
                        symbol={row.asset.symbol}
                        className="h-8 w-8 text-[10px]"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-sans text-sm font-semibold text-zinc-900">
                          {row.asset.symbol}
                        </div>
                        <div className="truncate font-sans text-[11px] font-normal text-zinc-500">
                          {row.asset.name} · {row.asset.chainCode}
                        </div>
                      </div>
                    </div>
                    <span className={cn('text-right', pnlTone(row.realizedPnlUsd))}>
                      {formatSignedUsd(row.realizedPnlUsd)}
                    </span>
                    <span className="text-right text-positive">
                      {formatUsd(row.grossProfitUsd)}
                    </span>
                    <span className="text-right text-negative">{formatUsd(row.grossLossUsd)}</span>
                    <span className="text-right">{tokenProfitFactor(row) ?? '—'}</span>
                    <span className="text-right">{row.tradesCount}</span>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
