import { useQuery } from '@tanstack/react-query';
import { fetchMarketTicker } from '@/lib/api';
import { useSignalDesign } from '@/lib/design';
import { formatPct, formatPrice, pnlTone } from '@/lib/format';
import { useSignalPreferences } from '@/lib/ui-preferences';
import { cn } from '@/lib/utils';
import type { MarketTickerItem } from '@nexter/contracts';

export function tickerLabel(item: MarketTickerItem): string {
  return `${item.symbol} ${formatPrice(item.priceUsd)} [${formatPct(item.change24hPct)}]`;
}

/** Airy Signal topbar ticker price formatting (mock precision by magnitude). */
export function signalTickerPrice(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '—';
  const digits = number >= 100 ? 0 : number >= 0.01 ? 2 : 4;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits === 4 ? 8 : digits,
  }).format(number);
}

export function HeaderTicker({ className }: { className?: string } = {}) {
  const signalDesign = useSignalDesign();
  const preferences = useSignalPreferences();
  const liveQuotes = !signalDesign || preferences.live !== 'off';
  const query = useQuery({
    queryKey: ['market-ticker'],
    queryFn: fetchMarketTicker,
    placeholderData: (previous) => previous,
    refetchInterval: liveQuotes ? 60_000 : false,
    staleTime: 30_000,
    retry: 2,
  });

  const items = query.data?.items ?? [];
  if (items.length === 0) return null;

  if (signalDesign) {
    return (
      <div
        aria-label="Курсы криптовалют"
        className={cn(
          'signal-ticker hidden min-w-0 flex-1 items-center overflow-hidden lg:flex',
          className,
        )}
      >
        <div className="fa-ticker-marquee">
          <div className="fa-ticker-track">
            {[0, 1].map((copy) => (
              <div key={copy} aria-hidden={copy === 1} className="fa-ticker-group">
                {items.map((item) => {
                  const change =
                    item.change24hPct === null || item.change24hPct === ''
                      ? null
                      : Number(item.change24hPct);
                  return (
                    <span key={`${copy}-${item.id}`} className="fa-ticker-item">
                      <b>{item.symbol}</b>
                      <span className="fa-ticker-price">{signalTickerPrice(item.priceUsd)} $</span>
                      <span
                        className={cn(
                          'fa-ticker-chg',
                          change === null || !Number.isFinite(change)
                            ? ''
                            : change >= 0
                              ? 'pos'
                              : 'neg',
                        )}
                      >
                        [{formatPct(item.change24hPct)}]
                      </span>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-label="Курсы криптовалют"
      className={cn('hidden min-w-0 flex-1 items-center overflow-hidden lg:flex', className)}
    >
      <div className="ticker-track flex w-max items-center gap-6">
        {[0, 1].map((copy) => (
          <div
            key={copy}
            aria-hidden={copy === 1}
            className="flex shrink-0 items-center gap-6 text-xs"
          >
            {items.map((item) => (
              <span key={`${copy}-${item.id}`} className="flex items-center gap-1.5">
                <span className="font-semibold text-zinc-800">{item.symbol}</span>
                <span className="font-mono tabular-nums text-zinc-600">
                  {formatPrice(item.priceUsd)}
                </span>
                <span className={`font-mono tabular-nums ${pnlTone(item.change24hPct)}`}>
                  [{formatPct(item.change24hPct)}]
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
