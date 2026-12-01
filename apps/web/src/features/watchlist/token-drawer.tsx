import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CheckIcon, CopyIcon } from '@/components/ui/icons';
import { Switch } from '@/components/ui/switch';
import { TokenIcon } from '@/components/token-icon';
import { searchWatchlistToken } from '@/lib/api';
import { formatPct, formatPrice, formatUsdCompact, pnlTone } from '@/lib/format';
import type { WatchlistEntry, WatchlistGroup } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { GroupChecklist } from './group-checklist';
import { TokenPriceChart } from './token-price-chart';

function changeTone(value: string | null): 'emerald' | 'rose' {
  return value && Number(value) < 0 ? 'rose' : 'emerald';
}

function TokenStat({
  label,
  value,
  tone = 'sky',
}: {
  label: string;
  value: string;
  tone?: 'emerald' | 'rose' | 'sky' | 'violet' | 'amber';
}) {
  return (
    <div className={`tone-surface tone-surface-${tone} rounded-xl border p-2.5`}>
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-600">{label}</div>
      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-zinc-900">
        {value}
      </div>
    </div>
  );
}

function ContractBlock({
  label,
  address,
  href,
}: {
  label: string;
  address: string | null;
  href: (address: string) => string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyAddress(): Promise<void> {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-zinc-500">{label}</div>
          {address ? (
            <a
              className="mt-0.5 block break-all font-mono text-xs text-emerald-800 hover:underline"
              href={href(address)}
              target="_blank"
              rel="noreferrer noopener"
            >
              {address}
            </a>
          ) : (
            <div className="mt-0.5 text-xs text-zinc-500">Не указан</div>
          )}
        </div>
        {address ? (
          <button
            type="button"
            onClick={() => void copyAddress()}
            aria-label={`Скопировать контракт ${label}`}
            title={copied ? 'Скопировано' : 'Скопировать адрес'}
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
              copied
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900'
            }`}
          >
            {copied ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
            <span className="sr-only" aria-live="polite">
              {copied ? 'Скопировано' : ''}
            </span>
          </button>
        ) : null}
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

  if (!entry) return null;

  const chainLabel =
    chain === 'bsc'
      ? 'BNB Smart Chain'
      : chain === 'ethereum'
        ? 'Ethereum'
        : chain === 'tron'
          ? 'TRON'
          : chain === 'solana'
            ? 'Solana'
            : chain;
  const bscAddress =
    entry.bscContractAddress ??
    (entry.asset.chainCode === 'bsc' ? entry.asset.contractAddress : null);
  const ethereumAddress =
    entry.ethereumContractAddress ??
    (entry.asset.chainCode === 'ethereum' ? entry.asset.contractAddress : null);
  const volume = market.data?.volume24hUsd ?? null;
  const liquidity = market.data?.liquidityUsd ?? null;
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const membershipGroupIds =
    entry.groupIds.length > 0 ? entry.groupIds : defaultGroupId ? [defaultGroupId] : [];
  const membershipGroups = membershipGroupIds.flatMap((groupId) => {
    const group = groupById.get(groupId);
    return group ? [group] : [];
  });
  const primaryGroupId =
    entry.groupId && membershipGroupIds.includes(entry.groupId)
      ? entry.groupId
      : defaultGroupId && membershipGroupIds.includes(defaultGroupId)
        ? defaultGroupId
        : (membershipGroupIds[0] ?? null);

  return (
    <Drawer
      open
      onClose={onClose}
      title={entry.asset.symbol}
      description={`${entry.asset.name} · ${chainLabel}`}
      wide
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {onDelete ? (
              <Button variant="danger" onClick={() => onDelete(entry)} disabled={deleteBusy}>
                Удалить
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Готово
            </Button>
            {onEdit ? (
              <Button onClick={() => onEdit(entry)} disabled={groupBusy}>
                Изменить
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <TokenIcon
              logoUrl={entry.logoUrl}
              symbol={entry.asset.symbol}
              className="h-12 w-12 text-sm"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-semibold text-zinc-900">{entry.asset.symbol}</span>
                <Badge tone="neutral">{entry.asset.chainCode}</Badge>
                {membershipGroups.map((group) => (
                  <Badge key={group.id} tone="info">
                    {group.name}
                  </Badge>
                ))}
              </div>
              <div className="text-sm text-zinc-500">{entry.asset.name}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-xl font-semibold text-zinc-900">
              {formatPrice(entry.priceUsd)}
            </div>
            <div className={`text-sm ${pnlTone(entry.change24hPct)}`}>
              {entry.change24hPct ? formatPct(entry.change24hPct) : '24ч: —'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 p-3">
          <TokenPriceChart entryId={entry.id} />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <TokenStat label="Курс" value={formatPrice(entry.priceUsd)} />
          <TokenStat
            label="Капитализация"
            value={entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}
            tone="violet"
          />
          <TokenStat
            label="Объём 24ч"
            value={volume ? formatUsdCompact(volume) : '—'}
            tone="amber"
          />
          <TokenStat
            label="Ликвидность"
            value={liquidity ? formatUsdCompact(liquidity) : '—'}
            tone="amber"
          />
          <TokenStat
            label="24ч"
            value={entry.change24hPct ? formatPct(entry.change24hPct) : '—'}
            tone={changeTone(entry.change24hPct)}
          />
          <TokenStat
            label="7д"
            value={entry.change7dPct ? formatPct(entry.change7dPct) : '—'}
            tone={changeTone(entry.change7dPct)}
          />
          <TokenStat
            label="30д"
            value={entry.change30dPct ? formatPct(entry.change30dPct) : '—'}
            tone={changeTone(entry.change30dPct)}
          />
          <TokenStat
            label="1г"
            value={entry.change1yPct ? formatPct(entry.change1yPct) : '—'}
            tone={changeTone(entry.change1yPct)}
          />
        </div>

        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Описание</div>
          <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">
            {entry.thesis ?? 'Описание не заполнено.'}
          </p>
        </div>

        {onSwapChange || onGroupsChange ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {onSwapChange ? (
              <div
                className={`flex h-full flex-col rounded-xl border px-3 py-2 ${
                  entry.swapEnabled
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-200 bg-rose-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`text-xs font-medium uppercase tracking-wide ${
                      entry.swapEnabled ? 'text-emerald-800' : 'text-rose-800'
                    }`}
                  >
                    Ончейн-свопы
                  </div>
                  <Switch
                    checked={entry.swapEnabled}
                    onChange={(checked) => onSwapChange(entry, checked)}
                    label={`Разрешить свопы ${entry.asset.symbol}`}
                    disabled={swapBusy}
                    offTone="danger"
                  />
                </div>
                <div
                  className={`mt-1 text-[11px] leading-4 ${
                    entry.swapEnabled ? 'text-emerald-800/75' : 'text-rose-800/75'
                  }`}
                >
                  {entry.swapEnabled ? 'Свопы разрешены.' : 'Свопы запрещены.'} Только для группы
                  «Избранное»; проверки router/selector/approval остаются.
                </div>
              </div>
            ) : null}

            {onGroupsChange ? (
              <div className="flex h-full flex-col rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
                <div className="text-[11px] leading-4 text-zinc-500">
                  Токен может быть в нескольких группах. Основная группа отмечена.
                </div>
                <div className="mt-2">
                  <GroupChecklist
                    groups={groups}
                    value={membershipGroupIds}
                    onChange={(groupIds) => onGroupsChange(entry, groupIds)}
                    primaryId={primaryGroupId}
                    disabled={groupBusy}
                    label="Группы"
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">Контракты</div>
          <div className="mt-1 space-y-2">
            <ContractBlock
              label="BNB Smart Chain"
              address={bscAddress}
              href={(address) => `https://bscscan.com/address/${address}`}
            />
            <ContractBlock
              label="Ethereum"
              address={ethereumAddress}
              href={(address) => `https://etherscan.io/address/${address}`}
            />
          </div>
        </div>
      </div>
    </Drawer>
  );
}
