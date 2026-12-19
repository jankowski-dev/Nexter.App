import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useSyncExternalStore } from 'react';

const sourceLabels: Record<string, string> = {
  dexscreener: 'DexScreener',
  coingecko: 'CoinGecko',
  stablecoin: 'стейблкоин $1',
  manual: 'ручная цена',
};

let freshnessTick = 0;
let freshnessTimer: number | null = null;
const freshnessListeners = new Set<() => void>();

function subscribeFreshness(listener: () => void): () => void {
  freshnessListeners.add(listener);
  if (freshnessTimer === null) {
    freshnessTimer = window.setInterval(() => {
      freshnessTick += 1;
      for (const current of freshnessListeners) current();
    }, 30_000);
  }
  return () => {
    freshnessListeners.delete(listener);
    if (freshnessListeners.size === 0 && freshnessTimer !== null) {
      window.clearInterval(freshnessTimer);
      freshnessTimer = null;
    }
  };
}

function getFreshnessSnapshot(): number {
  return freshnessTick;
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3 w-3" fill="none">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M12 7.5V12l3 1.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PriceFreshness({
  updatedAt,
  fetchedAt,
  source,
  className,
}: {
  updatedAt: string | null | undefined;
  fetchedAt: string | null | undefined;
  source?: string | null;
  className?: string;
}) {
  // One shared 30s clock for every row instead of one interval per card.
  useSyncExternalStore(subscribeFreshness, getFreshnessSnapshot, getFreshnessSnapshot);

  const value = fetchedAt ?? updatedAt;
  const title = [
    updatedAt ? `Цена изменилась: ${formatDateTime(updatedAt)}` : null,
    fetchedAt ? `Проверена: ${formatDateTime(fetchedAt)}` : null,
    source ? `Источник: ${sourceLabels[source] ?? source}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-zinc-400 ${className ?? ''}`}
      title={title || undefined}
    >
      <ClockIcon />
      {formatRelativeTime(value)}
    </span>
  );
}
