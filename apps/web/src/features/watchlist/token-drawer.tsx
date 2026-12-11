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

function changeValueTone(value: string | null): string {
  if (!value) return 'text-zinc-500';
  return new Decimal(value).lt(0) ? 'text-negative' : 'text-positive';
}

export function TokenChainIcons({
  bscAddress,
  ethereumAddress,
}: {
  bscAddress: string | null;
  ethereumAddress: string | null;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      {bscAddress ? (
        <span
          role="img"
          aria-label="BNB Smart Chain"
          title={bscAddress}
          className="flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white p-0.5"
        >
          <BnbIcon />
        </span>
      ) : null}
      {ethereumAddress ? (
        <span
          role="img"
          aria-label="Ethereum"
          title={ethereumAddress}
          className="flex h-6 w-6 items-center justify-center rounded-full border border-zinc-200 bg-white p-0.5"
        >
          <EthIcon />
        </span>
      ) : null}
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
    { label: 'Курс', value: formatPrice(entry.priceUsd) },
    { label: 'Кап.', value: entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—' },
    { label: 'Объём 24ч', value: volume ? formatUsdCompact(volume) : '—' },
    { label: 'Ликвидность', value: liquidity ? formatUsdCompact(liquidity) : '—' },
  ];

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[680px] grid-cols-9 rounded-xl border border-zinc-200 bg-white">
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
    <div className="flex flex-wrap gap-2">
      {cards.map((card) => (
        <div key={card.label} className="w-[128px] rounded-xl border border-zinc-200 p-2.5">
          <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">
            {card.label}
          </div>
          <div className={`mt-0.5 font-mono text-[13px] font-semibold tabular-nums ${card.tone}`}>
            {card.value}
          </div>
        </div>
      ))}
      <div className="w-[128px] rounded-xl border border-zinc-200 p-2.5">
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
      hideCloseButton
    >
      <div className="space-y-5">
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
                <TokenChainIcons bscAddress={bscAddress} ethereumAddress={ethereumAddress} />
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
