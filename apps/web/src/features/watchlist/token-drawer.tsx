import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { PencilIcon, TrashIcon } from '@/components/ui/icons';
import { Switch } from '@/components/ui/switch';
import { TokenIcon } from '@/components/token-icon';
import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import { fetchReports, searchWatchlistToken } from '@/lib/api';
import {
  formatPct,
  formatPrice,
  formatRatio,
  formatSignedUsd,
  formatUsd,
  formatUsdCompact,
} from '@/lib/format';
import type { ReportAsset, WatchlistEntry, WatchlistGroup } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { TokenGroupPicker } from './token-groups';
import { TokenPriceChart } from './token-price-chart';
import '../trading/signal-trading.css';

function changeValueTone(value: string | null): string {
  if (!value) return 'text-zinc-500';
  return new Decimal(value).lt(0) ? 'text-negative' : 'text-positive';
}

const CHAIN_LABELS: Record<string, string> = {
  ethereum: 'Ethereum',
  'binance-smart-chain': 'BNB Smart Chain',
  tron: 'Tron',
  monad: 'Monad',
  solana: 'Solana',
  'polygon-pos': 'Polygon',
  'arbitrum-one': 'Arbitrum',
  base: 'Base',
  'optimistic-ethereum': 'Optimism',
  'avalanche-c-chain': 'Avalanche',
};

const CHAIN_COLORS: Record<string, string> = {
  tron: '#ff060a',
  monad: '#836ef9',
  solana: '#14f195',
  'polygon-pos': '#8247e5',
  'arbitrum-one': '#2d374b',
  base: '#0052ff',
  'optimistic-ethereum': '#ff0420',
  'avalanche-c-chain': '#e84142',
};

const CHAIN_ORDER = Object.keys(CHAIN_LABELS);

function ChainBadge({ platform }: { platform: string }) {
  const label = CHAIN_LABELS[platform] ?? platform;
  const color = CHAIN_COLORS[platform] ?? '#71717a';
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 text-[10px] font-semibold text-white"
      style={{ backgroundColor: color }}
    >
      {label.slice(0, 1)}
    </span>
  );
}

export function TokenChainIcons({
  bscAddress,
  ethereumAddress,
  platforms,
}: {
  bscAddress: string | null;
  ethereumAddress: string | null;
  platforms?: Record<string, string> | null;
}) {
  const entries = new Map<string, string>();
  if (platforms) {
    for (const [platform, address] of Object.entries(platforms)) {
      if (address.trim()) entries.set(platform, address);
    }
  }
  if (bscAddress) entries.set('binance-smart-chain', bscAddress);
  if (ethereumAddress) entries.set('ethereum', ethereumAddress);

  const ordered = [...entries.entries()].sort(([left], [right]) => {
    const a = CHAIN_ORDER.indexOf(left);
    const b = CHAIN_ORDER.indexOf(right);
    return (a === -1 ? CHAIN_ORDER.length : a) - (b === -1 ? CHAIN_ORDER.length : b);
  });

  if (ordered.length === 0) return null;

  return (
    <span className="inline-flex items-center gap-1">
      {ordered.map(([platform, address]) => {
        if (platform === 'binance-smart-chain') {
          return (
            <span
              key={platform}
              role="img"
              aria-label="BNB Smart Chain"
              title={address}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white p-0.5"
            >
              <BnbIcon />
            </span>
          );
        }
        if (platform === 'ethereum') {
          return (
            <span
              key={platform}
              role="img"
              aria-label="Ethereum"
              title={address}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white p-0.5"
            >
              <EthIcon />
            </span>
          );
        }
        return <ChainBadge key={platform} platform={platform} />;
      })}
    </span>
  );
}

export function TokenMetricsRow({
  entry,
  volume,
  liquidity,
}: {
  entry: WatchlistEntry;
  volume: string | null;
  liquidity: string | null;
}) {
  const cells: ReadonlyArray<{ label: string; value: string; tone?: string }> = [
    {
      label: '24ч',
      value: entry.change24hPct ? formatPct(entry.change24hPct) : '—',
      tone: changeValueTone(entry.change24hPct),
    },
    {
      label: '7д',
      value: entry.change7dPct ? formatPct(entry.change7dPct) : '—',
      tone: changeValueTone(entry.change7dPct),
    },
    {
      label: '30д',
      value: entry.change30dPct ? formatPct(entry.change30dPct) : '—',
      tone: changeValueTone(entry.change30dPct),
    },
    {
      label: '3м',
      value: entry.change90dPct ? formatPct(entry.change90dPct) : '—',
      tone: changeValueTone(entry.change90dPct),
    },
    {
      label: '1г',
      value: entry.change1yPct ? formatPct(entry.change1yPct) : '—',
      tone: changeValueTone(entry.change1yPct),
    },
    { label: 'Кап.', value: entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—' },
    { label: 'Объём 24ч', value: volume ? formatUsdCompact(volume) : '—' },
    { label: 'Ликвидность', value: liquidity ? formatUsdCompact(liquidity) : '—' },
  ];

  return (
    <div className="overflow-x-auto">
      <div className="grid w-full grid-cols-8 rounded-xl border border-zinc-200 bg-white">
        {cells.map((cell, index) => (
          <div
            key={cell.label}
            className={`px-1.5 py-2 ${index > 0 ? 'border-l border-zinc-100' : ''}`}
          >
            <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">
              {cell.label}
            </div>
            <div
              className={`mt-0.5 truncate font-mono text-[11px] font-semibold tabular-nums ${cell.tone ?? 'text-zinc-800'}`}
            >
              {cell.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TokenTradeStats({ stats }: { stats: ReportAsset | null }) {
  const cards = [
    {
      label: 'PL за всё время',
      value: stats ? formatSignedUsd(stats.realizedPnlUsd) : '—',
      tone: stats
        ? new Decimal(stats.realizedPnlUsd).lt(0)
          ? 'text-negative'
          : 'text-positive'
        : 'text-zinc-500',
    },
    {
      label: 'Общий убыток',
      value: stats ? formatUsd(stats.grossLossUsd) : '—',
      tone: 'text-negative',
    },
    {
      label: 'Общая прибыль',
      value: stats ? formatUsd(stats.grossProfitUsd) : '—',
      tone: 'text-positive',
    },
    {
      label: 'PF',
      value: stats ? formatRatio(stats.profitFactor) : '—',
      tone: 'text-zinc-800',
    },
  ];

  return (
    <div className="grid grid-cols-5 gap-2">
      {cards.map((card) => (
        <div key={card.label} className="min-w-0 rounded-xl border border-zinc-200 p-2.5">
          <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">
            {card.label}
          </div>
          <div className={`mt-0.5 font-mono text-[13px] font-semibold tabular-nums ${card.tone}`}>
            {card.value}
          </div>
        </div>
      ))}
      <div className="min-w-0 rounded-xl border border-zinc-200 p-2.5">
        <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">Сделки</div>
        <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums">
          <span data-testid="token-trade-win" className="text-positive">
            {stats ? stats.winningTrades : '—'}
          </span>
          <span className="mx-0.5 text-zinc-300">/</span>
          <span data-testid="token-trade-loss" className="text-negative">
            {stats ? stats.losingTrades : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function TokenDrawer({
  entry,
  groups = [],
  defaultGroupId,
  onGroupsChange,
  groupBusy = false,
  onSwapChange,
  swapBusy = false,
  onBuy,
  onClose,
  onEdit,
  onDelete,
  deleteBusy = false,
  error,
}: {
  entry: WatchlistEntry | null;
  groups?: WatchlistGroup[];
  defaultGroupId?: string | null;
  onGroupsChange?: (entry: WatchlistEntry, groupIds: string[]) => void;
  groupBusy?: boolean;
  onSwapChange?: (entry: WatchlistEntry, swapEnabled: boolean) => void;
  swapBusy?: boolean;
  onBuy?: (entry: WatchlistEntry) => void;
  onClose: () => void;
  onEdit?: (entry: WatchlistEntry) => void;
  onDelete?: (entry: WatchlistEntry) => void;
  deleteBusy?: boolean;
  error?: string | null;
}) {
  const chain = entry?.asset.chainCode;
  const searchChain = chain === 'bsc' || chain === 'ethereum' ? chain : null;
  const searchAddress = entry
    ? searchChain === 'bsc'
      ? (entry.bscContractAddress ?? entry.asset.contractAddress)
      : searchChain === 'ethereum'
        ? (entry.ethereumContractAddress ?? entry.asset.contractAddress)
        : null
    : null;

  const market = useQuery({
    queryKey: ['token-market', searchChain, searchAddress],
    queryFn: () =>
      searchWatchlistToken({
        chain: searchChain as 'bsc' | 'ethereum',
        address: searchAddress as string,
      }),
    enabled: Boolean(searchChain && searchAddress),
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 0,
  });
  const reports = useQuery({
    queryKey: ['reports', 'all-time'],
    queryFn: () => fetchReports(),
    staleTime: 60_000,
    enabled: Boolean(entry),
  });

  if (!entry) return null;

  const bscAddress =
    entry.bscContractAddress ??
    (entry.asset.chainCode === 'bsc' ? entry.asset.contractAddress : null);
  const ethereumAddress =
    entry.ethereumContractAddress ??
    (entry.asset.chainCode === 'ethereum' ? entry.asset.contractAddress : null);
  const volume = market.data?.volume24hUsd ?? null;
  const liquidity = market.data?.liquidityUsd ?? null;
  const membershipGroupIds =
    entry.groupIds.length > 0 ? entry.groupIds : defaultGroupId ? [defaultGroupId] : [];
  const tradeStats = reports.data?.byAsset.find((row) => row.asset.id === entry.asset.id) ?? null;

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Токен ${entry.asset.symbol}`}
      titleAccessory={
        <TokenChainIcons
          bscAddress={bscAddress}
          ethereumAddress={ethereumAddress}
          platforms={market.data?.platforms}
        />
      }
      headerActions={
        <>
          {onEdit ? (
            <Button
              variant="ghost"
              className="h-9 w-9 p-0"
              aria-label="Изменить токен"
              title="Изменить"
              disabled={groupBusy}
              onClick={() => onEdit(entry)}
            >
              <PencilIcon className="h-5 w-5" />
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              variant="ghost"
              className="h-9 w-9 p-0 text-zinc-500 hover:text-red-700"
              aria-label="Удалить токен"
              title="Удалить"
              disabled={deleteBusy}
              onClick={() => onDelete(entry)}
            >
              <TrashIcon className="h-5 w-5" />
            </Button>
          ) : null}
        </>
      }
      footer={
        onBuy ? (
          <Button className="ml-auto" onClick={() => onBuy(entry)}>
            Купить
          </Button>
        ) : undefined
      }
      hideCloseButton
    >
      <div className="st-drawer-form st-token-drawer space-y-5">
        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <TokenIcon
              logoUrl={entry.logoUrl}
              symbol={entry.asset.symbol}
              className="h-12 w-12 text-sm"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-semibold text-zinc-900">{entry.asset.symbol}</span>
              </div>
              <div className="text-sm text-zinc-500">{entry.asset.name}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-xl font-semibold text-zinc-900">
              {formatPrice(entry.priceUsd)}
            </div>
            <div className={`text-sm ${changeValueTone(entry.change24hPct)}`}>
              {entry.change24hPct ? formatPct(entry.change24hPct) : '24ч: —'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 p-3">
          <TokenPriceChart entryId={entry.id} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {onSwapChange ? (
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-700">
              <span>Swap</span>
              <Switch
                checked={entry.swapEnabled}
                onChange={(checked) => onSwapChange(entry, checked)}
                label={`Разрешить свопы ${entry.asset.symbol}`}
                disabled={swapBusy}
              />
            </div>
          ) : (
            <span />
          )}
          {onGroupsChange ? (
            <div className="max-w-full overflow-x-auto">
              <TokenGroupPicker
                groups={groups}
                value={membershipGroupIds}
                onChange={(groupIds) => onGroupsChange(entry, groupIds)}
                disabled={groupBusy}
              />
            </div>
          ) : null}
        </div>

        <TokenMetricsRow entry={entry} volume={volume} liquidity={liquidity} />

        <div>
          <div className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
            Торговля токеном
          </div>
          <TokenTradeStats stats={tradeStats} />
        </div>
      </div>
    </Drawer>
  );
}
