import { Button } from '@/components/ui/button';
import { ChevronRightIcon } from '@/components/ui/icons';
import { LiveValue } from '@/components/ui/live-value';
import { TokenIcon } from '@/components/token-icon';
import { useSignalDesign } from '@/lib/design';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/format';
import { useUi2Scope } from '@/lib/ui-v2';
import type { Asset, WatchlistEntry } from '@nexter/contracts';
import { WeeklyPriceChart } from './weekly-price-chart';

export const TOKEN_METRIC_GRID =
  'grid grid-cols-2 gap-x-4 gap-y-1 text-right sm:grid-cols-[78px_78px_84px_78px_108px]';

const TOKEN_METRIC_LABELS = ['7д', '30д', '3 мес', '1г', 'Кап.'] as const;

export function TokenMetricsHeader() {
  return (
    <div className={`ui2-token-metrics-header ${TOKEN_METRIC_GRID} hidden xl:grid`}>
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

function changeTextTone(value: string | null): string {
  if (!value) return 'text-zinc-500';
  return Number(value) < 0 ? 'text-rose-600' : 'text-sky-600';
}

export function tokenNetworkLabel(chainCode: string): string {
  switch (chainCode) {
    case 'bsc':
      return 'BSC';
    case 'ethereum':
      return 'Ethereum';
    case 'tron':
      return 'Tron';
    case 'monad':
      return 'Monad';
    default:
      return chainCode ? chainCode.toUpperCase() : '—';
  }
}

function signalTone(value: string | null): string | undefined {
  if (value === null || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return undefined;
  return number > 0 ? 'st-pos' : 'st-neg';
}

export function TokenBlock({
  entry,
  onOpen,
  onBuy,
  testId,
}: {
  entry: WatchlistEntry;
  onOpen: () => void;
  onBuy?: (asset: Asset, marketPriceUsd: string | null) => void;
  testId?: string;
}) {
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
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

  if (signal) {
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
        className="ui2-token-row st-token-row"
      >
        <div className="st-token-id">
          <TokenIcon
            logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
            symbol={entry.asset.symbol}
            className="h-9 w-9 shrink-0 text-[10px]"
          />
          <div className="min-w-0">
            <div className="st-token-sym-line">
              <b>{entry.asset.symbol}</b>
              <span>{entry.asset.name}</span>
            </div>
            <div className="st-token-sub">{tokenNetworkLabel(entry.asset.chainCode)}</div>
          </div>
        </div>

        <div className="st-token-price" data-label="Цена">
          <LiveValue value={formatPrice(entry.priceUsd)}>
            <b>{formatPrice(entry.priceUsd)} $</b>
          </LiveValue>
        </div>

        <div className="st-token-metric" data-label="24ч">
          <span className={signalTone(entry.change24hPct)}>{change24h}</span>
        </div>
        <div className="st-token-metric st-token-col-7d" data-label="7д">
          <span className={signalTone(entry.change7dPct)}>{change7d}</span>
        </div>
        <div className="st-token-metric st-token-col-30d" data-label="30д">
          <span className={signalTone(entry.change30dPct)}>{change30d}</span>
        </div>
        <div className="st-token-metric st-token-col-90d" data-label="3 мес">
          <span className={signalTone(entry.change90dPct)}>{change90d}</span>
        </div>
        <div className="st-token-metric st-token-1y" data-label="1г / кап.">
          <b className={signalTone(entry.change1yPct)}>{change1y}</b>
          <small>{entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}</small>
        </div>

        <div className="st-token-action">
          {onBuy ? (
            <button
              type="button"
              className="ui2-token-buy st-token-buy"
              aria-label={`Купить ${entry.asset.symbol}`}
              title={`Купить ${entry.asset.symbol}`}
              onClick={(event) => {
                event.stopPropagation();
                onBuy(tradeAsset, entry.priceUsd);
              }}
              onKeyDown={(event) => event.stopPropagation()}
            >
              Купить
            </button>
          ) : (
            <span className="st-token-chevron" aria-hidden="true">
              <ChevronRightIcon className="h-4 w-4" />
            </span>
          )}
        </div>
      </div>
    );
  }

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
      className="ui2-token-row cursor-pointer rounded-xl border border-zinc-200 px-2.5 py-2 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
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

        <div className={`flex shrink-0 justify-start ${ui2 ? 'w-11' : 'w-[92px]'}`}>
          {onBuy ? (
            ui2 ? (
              <button
                type="button"
                className="ui2-token-buy"
                aria-label={`Купить ${entry.asset.symbol}`}
                title={`Купить ${entry.asset.symbol}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onBuy(tradeAsset, entry.priceUsd);
                }}
                onKeyDown={(event) => event.stopPropagation()}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5" fill="none">
                  <path
                    d="M12 5v14M5 12h14"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ) : (
              <Button
                className="h-8 px-3 text-xs"
                onClick={(event) => {
                  event.stopPropagation();
                  onBuy(tradeAsset, entry.priceUsd);
                }}
              >
                Купить
              </Button>
            )
          ) : null}
        </div>

        <div className="w-[140px] shrink-0">
          <WeeklyPriceChart points={entry.sparkline} compact />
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
