import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CheckIcon, ChevronDownIcon, CopyIcon, PencilIcon, TrashIcon } from '@/components/ui/icons';
import { Switch } from '@/components/ui/switch';
import { TokenIcon } from '@/components/token-icon';
import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import { searchWatchlistToken } from '@/lib/api';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/format';
import type { WatchlistEntry, WatchlistGroup } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { TokenGroupPicker } from './token-groups';
import { TokenPriceChart } from './token-price-chart';

function changeTone(value: string | null): 'sky' | 'rose' | 'neutral' {
  if (!value) return 'neutral';
  return Number(value) < 0 ? 'rose' : 'sky';
}

function ChangeStat({ label, value }: { label: string; value: string | null }) {
  const tone = changeTone(value);
  const toneClass =
    tone === 'sky'
      ? 'tone-surface tone-surface-sky text-sky-900'
      : tone === 'rose'
        ? 'tone-surface tone-surface-rose text-rose-900'
        : 'border-zinc-200 bg-transparent text-zinc-500';
  return (
    <div className={`rounded-xl border p-2.5 ${toneClass}`}>
      <div className="text-[9px] font-medium uppercase tracking-wide opacity-70">{label}</div>
      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums">
        {value ? formatPct(value) : '—'}
      </div>
    </div>
  );
}

function PlainStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-200/70 p-2.5">
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-900">
        {value}
      </div>
    </div>
  );
}

function ContractMenu({
  bscAddress,
  ethereumAddress,
}: {
  bscAddress: string | null;
  ethereumAddress: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const contracts = [
    { key: 'bsc', label: 'BNB Smart Chain', icon: <BnbIcon />, address: bscAddress },
    { key: 'ethereum', label: 'Ethereum', icon: <EthIcon />, address: ethereumAddress },
  ].filter((item) => Boolean(item.address));

  async function copy(key: string, address: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Контракты токена"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 text-[11px] text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
      >
        Контракты
        <ChevronDownIcon
          className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Контракты токена"
          className="absolute left-0 top-full z-50 mt-2 w-[360px] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl"
        >
          {contracts.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-zinc-500">Контракты не указаны</div>
          ) : (
            contracts.map((item) => {
              const address = item.address as string;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  onClick={() => void copy(item.key, address)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-zinc-50"
                  title="Скопировать адрес"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                    {item.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-medium text-zinc-500">
                      {item.label}
                    </span>
                    <span className="block break-all font-mono text-[10px] text-zinc-800">
                      {address}
                    </span>
                  </span>
                  <span className="mt-0.5 shrink-0 text-zinc-400">
                    {copied === item.key ? (
                      <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <CopyIcon className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : null}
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

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Токен ${entry.asset.symbol}`}
      headerStart={
        onSwapChange ? (
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-700">
            <span>Swap</span>
            <Switch
              checked={entry.swapEnabled}
              onChange={(checked) => onSwapChange(entry, checked)}
              label={`Разрешить свопы ${entry.asset.symbol}`}
              disabled={swapBusy}
            />
          </div>
        ) : undefined
      }
      headerActions={
        <>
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
                <ContractMenu bscAddress={bscAddress} ethereumAddress={ethereumAddress} />
              </div>
              <div className="text-sm text-zinc-500">{entry.asset.name}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-xl font-semibold text-zinc-900">
              {formatPrice(entry.priceUsd)}
            </div>
            <div
              className={`text-sm ${
                changeTone(entry.change24hPct) === 'rose'
                  ? 'text-rose-600'
                  : changeTone(entry.change24hPct) === 'sky'
                    ? 'text-sky-600'
                    : 'text-zinc-500'
              }`}
            >
              {entry.change24hPct ? formatPct(entry.change24hPct) : '24ч: —'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 p-3">
          <TokenPriceChart entryId={entry.id} />
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <ChangeStat label="24ч" value={entry.change24hPct} />
            <ChangeStat label="7д" value={entry.change7dPct} />
            <ChangeStat label="30д" value={entry.change30dPct} />
            <ChangeStat label="3 мес" value={entry.change90dPct} />
            <ChangeStat label="1г" value={entry.change1yPct} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <PlainStat label="Курс" value={formatPrice(entry.priceUsd)} />
            <PlainStat
              label="Капитализация"
              value={entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}
            />
            <PlainStat label="Объём 24ч" value={volume ? formatUsdCompact(volume) : '—'} />
            <PlainStat label="Ликвидность" value={liquidity ? formatUsdCompact(liquidity) : '—'} />
          </div>
        </div>

        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Описание</div>
          <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">
            {entry.thesis ?? 'Описание не заполнено.'}
          </p>
        </div>

        {onGroupsChange ? (
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Группы</div>
            <div className="mt-2">
              <TokenGroupPicker
                groups={groups}
                value={membershipGroupIds}
                onChange={(groupIds) => onGroupsChange(entry, groupIds)}
                disabled={groupBusy}
              />
            </div>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
