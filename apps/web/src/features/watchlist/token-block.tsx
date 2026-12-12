import { Button } from '@/components/ui/button';
import { LiveValue } from '@/components/ui/live-value';
import { TokenIcon } from '@/components/token-icon';
import {
  formatPct,
  formatPrice,
  formatRatio,
  formatSignedUsd,
  formatUsd,
  formatUsdCompact,
  pnlTone,
} from '@/lib/format';
import type { Asset, ReportAsset, WatchlistEntry } from '@nexter/contracts';
import type { ReactNode } from 'react';
import { WeeklyPriceChart } from './weekly-price-chart';

export const TOKEN_METRIC_GRID =
  'grid grid-cols-2 gap-x-4 gap-y-1 text-right sm:grid-cols-[78px_78px_84px_78px_108px]';

const TOKEN_METRIC_LABELS = ['7д', '30д', '3 мес', '1г', 'Кап.'] as const;

export function TokenMetricsHeader() {
  return (
    <div className={`${TOKEN_METRIC_GRID} hidden xl:grid`}>
      {TOKEN_METRIC_LABELS.map((label) => (
        <div key={label} className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
          {label}
        </div>
      ))}
    </div>
  );
}

function TokenMetric({ value, tone }: { value: string; tone?: string }) {
  return (
    <div className={`font-mono text-[14px] font-semibold tabular-nums ${tone ?? 'text-zinc-700'}`}>
      {value}
    </div>
  );
}

function TokenStat({
  label,
  value,
  tone,
  testId,
}: {
  label: string;
  value: ReactNode;
  tone?: string;
  testId?: string;
}) {
  return (
    <div className="text-right">
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">{label}</div>
      <div
        data-testid={testId}
        className={`mt-0.5 font-mono text-[14px] font-semibold tabular-nums ${tone ?? 'text-zinc-700'}`}
      >
        {value}
      </div>
    </div>
  );
}

function changeTextTone(value: string | null): string {
  if (!value) return 'text-zinc-500';
  return Number(value) < 0 ? 'text-rose-600' : 'text-sky-600';
}

export function TokenBlock({
  entry,
  onOpen,
  onBuy,
  realizedPnlUsd = null,
  tradeStats = null,
  testId,
}: {
  entry: WatchlistEntry;
  onOpen: () => void;
  onBuy?: (asset: Asset, marketPriceUsd: string | null) => void;
  realizedPnlUsd?: string | null;
  tradeStats?: ReportAsset | null;
  testId?: string;
}) {
  const chainAddress =
    entry.asset.chainCode === 'bsc'
      ? entry.bscContractAddress
      : entry.asset.chainCode === 'ethereum'
        ? entry.ethereumContractAddress
        : null;
  const tradeAsset: Asset = {
    ...entry.asset,
    contractAddress: entry.asset.contractAddress ?? chainAddress,
  };
  const change24h = entry.change24hPct ? formatPct(entry.change24hPct) : '—';
  const change7d = entry.change7dPct ? formatPct(entry.change7dPct) : '—';
  const change30d = entry.change30dPct ? formatPct(entry.change30dPct) : '—';
  const change90d = entry.change90dPct ? formatPct(entry.change90dPct) : '—';
  const change1y = entry.change1yPct ? formatPct(entry.change1yPct) : '—';

  return (
    <div
      data-testid={testId ?? `token-block-${entry.asset.symbol}`}
      role="group"
      tabIndex={0}
      aria-label={`Токен ${entry.asset.symbol}: открыть карточку`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      className="cursor-pointer rounded-xl border border-zinc-200 px-2.5 py-2 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 2xl:flex-nowrap">
        <div className="flex w-[320px] min-w-[320px] max-w-[320px] shrink-0 items-center gap-2.5">
          <TokenIcon
            logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
            symbol={entry.asset.symbol}
            className="h-8 w-8 shrink-0 text-[9px]"
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 text-[13px] font-semibold text-zinc-900">
                {entry.asset.symbol}
              </span>
              <span className="truncate text-[11px] text-zinc-500">[{entry.asset.name}]</span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <LiveValue value={formatPrice(entry.priceUsd)}>
                <span className="font-mono text-[16px] font-semibold tracking-tight text-zinc-900">
                  {formatPrice(entry.priceUsd)}
                </span>
              </LiveValue>
              <span className={`text-[12px] font-medium ${changeTextTone(entry.change24hPct)}`}>
                {change24h}
              </span>
            </div>
          </div>
        </div>

        <div className="flex w-[92px] shrink-0 justify-start">
          {onBuy ? (
            <Button
              className="h-8 px-3 text-xs"
              onClick={(event) => {
                event.stopPropagation();
                onBuy(tradeAsset, entry.priceUsd);
              }}
            >
              Купить
            </Button>
          ) : null}
        </div>

        <div className="w-[140px] shrink-0">
          <WeeklyPriceChart points={entry.sparkline} compact />
        </div>

        <div className="flex min-w-[390px] flex-1 flex-wrap items-end gap-x-4 gap-y-2">
          <div className="pb-0.5 text-[9px] font-medium uppercase tracking-wide text-zinc-400">
            За всё время
          </div>
          <TokenStat
            label="P&L"
            value={realizedPnlUsd ? formatSignedUsd(realizedPnlUsd) : '—'}
            tone={pnlTone(realizedPnlUsd)}
          />
          <TokenStat
            label="Убыток"
            value={tradeStats ? formatUsd(tradeStats.grossLossUsd) : '—'}
            tone="text-negative"
          />
          <TokenStat
            label="Прибыль"
            value={tradeStats ? formatUsd(tradeStats.grossProfitUsd) : '—'}
            tone="text-positive"
          />
          <TokenStat
            label="PF"
            value={tradeStats ? formatRatio(tradeStats.profitFactor) : '—'}
            tone="text-zinc-700"
          />
          <div className="text-right">
            <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">
              Сделки
            </div>
            <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums">
              <span data-testid="token-trades-win" className="text-positive">
                {tradeStats ? tradeStats.winningTrades : '—'}
              </span>
              <span className="mx-0.5 text-zinc-300">/</span>
              <span data-testid="token-trades-loss" className="text-negative">
                {tradeStats ? tradeStats.losingTrades : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className={`${TOKEN_METRIC_GRID} ml-auto`}>
          <TokenMetric value={change7d} tone={changeTextTone(entry.change7dPct)} />
          <TokenMetric value={change30d} tone={changeTextTone(entry.change30dPct)} />
          <TokenMetric value={change90d} tone={changeTextTone(entry.change90dPct)} />
          <TokenMetric value={change1y} tone={changeTextTone(entry.change1yPct)} />
          <TokenMetric value={entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'} />
        </div>
      </div>
    </div>
  );
}
