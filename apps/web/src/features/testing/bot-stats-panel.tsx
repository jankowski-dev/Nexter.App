import { TokenIcon } from '@/components/token-icon';
import { ChevronDownIcon } from '@/components/ui/icons';
import { formatSignedUsd, formatUsd, pnlTone } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Decimal } from 'decimal.js';
import { useState, type ReactNode } from 'react';
import type { BotStats, BotTradeSummary } from '@nexter/contracts';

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

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">{label}</div>
      <div className={cn('mt-0.5 font-mono text-[13px] font-medium tabular-nums', tone)}>
        {value}
      </div>
    </div>
  );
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
  const [open, setOpen] = useState(true);
  const averagePf = averageTokenProfitFactor(rows);
  const summaryTone = pnlTone(stats.realizedPnlUsd);

  return (
    <div className="rounded-xl bg-zinc-50 p-3.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full flex-wrap items-start justify-between gap-3 text-left"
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
        <div className="grid flex-1 grid-cols-2 gap-x-5 gap-y-2 text-right sm:grid-cols-5">
          <Stat label="PL" value={formatSignedUsd(stats.realizedPnlUsd)} tone={summaryTone} />
          <Stat label="Доход" value={formatUsd(stats.grossProfitUsd)} tone="text-positive" />
          <Stat label="Убыток" value={formatUsd(stats.grossLossUsd)} tone="text-negative" />
          <Stat label="PF (средний)" value={averagePf ?? '—'} />
          <Stat label="Сделок" value={stats.tradesCount} />
        </div>
      </button>

      {open ? (
        <div className="mt-3 space-y-2">
          {loading ? (
            <p className="text-xs text-zinc-400">Загружаю…</p>
          ) : error ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-700">
              <span>{error}</span>
              <button type="button" className="text-sky-600 underline" onClick={onRetry}>
                Повторить
              </button>
            </div>
          ) : rows.length === 0 ? (
            <p className="text-xs text-zinc-400">Сделок пока нет.</p>
          ) : (
            rows.map((row) => (
              <div
                key={row.asset.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-2.5"
              >
                <div className="flex min-w-[150px] items-center gap-2.5">
                  <TokenIcon
                    logoUrl={row.asset.logoUrl}
                    symbol={row.asset.symbol}
                    className="h-8 w-8 text-[10px]"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-zinc-900">
                      {row.asset.symbol}
                    </div>
                    <div className="truncate text-[11px] text-zinc-500">
                      {row.asset.name} · {row.asset.chainCode}
                    </div>
                  </div>
                </div>
                <div className="ml-auto grid grid-cols-2 gap-x-5 gap-y-1 text-right sm:grid-cols-5">
                  <Stat
                    label="PL"
                    value={formatSignedUsd(row.realizedPnlUsd)}
                    tone={pnlTone(row.realizedPnlUsd)}
                  />
                  <Stat label="Доход" value={formatUsd(row.grossProfitUsd)} tone="text-positive" />
                  <Stat label="Убыток" value={formatUsd(row.grossLossUsd)} tone="text-negative" />
                  <Stat label="PF" value={tokenProfitFactor(row) ?? '—'} />
                  <Stat label="Сделок" value={row.tradesCount} />
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
