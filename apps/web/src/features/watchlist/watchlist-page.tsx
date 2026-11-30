import { Badge } from '@/components/ui/badge';
import { ChainToggle } from '@/components/chain-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ListToolbar, TabGroup } from '@/components/ui/list-toolbar';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TrashIcon } from '@/components/ui/icons';
import { TokenIcon } from '@/components/token-icon';
import { selectDrawerEntry } from './drawer-entry';
import { selectGroupBadges } from './group-badges';
import { GroupChecklist } from './group-checklist';
import { TokenBlock } from './token-block';
import { Textarea } from '@/components/ui/textarea';
import {
  archiveWatchlist,
  createWatchlistFromContract,
  createWatchlistGroup,
  deleteWatchlistGroup,
  fetchReports,
  fetchWatchlist,
  fetchWatchlistGroups,
  searchWatchlistToken,
  updateWatchlist,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatPct, formatPrice, formatUsd, pnlTone } from '@/lib/format';
import { filterBySearch } from '@/lib/search';
import { compressTokenIcon } from '@/lib/image';
import { useConfirm } from '@/lib/confirm';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Asset, WatchlistEntry, WatchlistTokenSearchResult } from '@nexter/contracts';
import { TokenDrawer } from './token-drawer';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { useRuntimeSettings } from '../settings/use-settings';

function isValidIconValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return true;

  try {
    const url = new URL(trimmed);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'coin-images.coingecko.com' || url.hostname === 'assets.coingecko.com')
    );
  } catch {
    return false;
  }
}

type TokenSortKey = 'default' | 'marketCap' | 'change24h';

const TOKEN_SORT_LABELS: Record<TokenSortKey, string> = {
  default: 'По умолчанию',
  marketCap: 'Капитализация',
  change24h: '24ч',
};

function sortValue(entry: WatchlistEntry, key: Exclude<TokenSortKey, 'default'>): number | null {
  const raw = key === 'marketCap' ? entry.marketCapUsd : entry.change24hPct;
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function WatchlistPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<TokenSortKey>('default');
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const defaultGroupApplied = useRef(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WatchlistEntry | null>(null);
  const [thesis, setThesis] = useState('');
  const [bscContractAddress, setBscContractAddress] = useState('');
  const [ethereumContractAddress, setEthereumContractAddress] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoUrlText, setLogoUrlText] = useState('');
  const [iconUploading, setIconUploading] = useState(false);
  const iconFileRef = useRef<HTMLInputElement>(null);
  const [drawerEntryId, setDrawerEntryId] = useState<string | null>(null);
  const [drawerSnapshot, setDrawerSnapshot] = useState<WatchlistEntry | null>(null);
  const [buyTarget, setBuyTarget] = useState<{
    asset: Asset;
    marketPriceUsd: string | null;
  } | null>(null);
  const [editGroupIds, setEditGroupIds] = useState<string[]>([]);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupError, setGroupError] = useState<string | null>(null);
  const [addTokenOpen, setAddTokenOpen] = useState(false);
  const [searchChain, setSearchChain] = useState<'bsc' | 'ethereum'>('bsc');
  const [searchAddress, setSearchAddress] = useState('');
  const [searchResult, setSearchResult] = useState<WatchlistTokenSearchResult | null>(null);
  const [searchGroupId, setSearchGroupId] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runtime = useRuntimeSettings();

  const groups = useQuery({ queryKey: ['watchlist-groups'], queryFn: fetchWatchlistGroups });
  const defaultGroup = groups.data?.groups.find((group) => group.isDefault);
  const effectiveSearchGroupId = searchGroupId || defaultGroup?.id || '';

  const watchlist = useInfiniteQuery({
    queryKey: ['watchlist', selectedGroupId],
    queryFn: ({ pageParam }) =>
      fetchWatchlist(false, pageParam ?? undefined, selectedGroupId ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    refetchInterval: runtime.watchlistPollSeconds * 1000,
  });
  const reports = useQuery({
    queryKey: ['reports', 'all-time'],
    queryFn: () => fetchReports(),
    staleTime: 60_000,
  });
  const realizedPnlByAsset = new Map(
    reports.data?.byAsset.map((row) => [row.asset.id, row.realizedPnlUsd]) ?? [],
  );
  const entries = watchlist.data?.pages.flatMap((page) => page.data) ?? [];
  const searchEntries = filterBySearch(entries, search, (entry) => [
    entry.asset.symbol,
    entry.asset.name,
    entry.asset.contractAddress,
    entry.asset.chainCode,
    entry.bscContractAddress,
    entry.ethereumContractAddress,
    entry.thesis,
  ]);
  const sortedEntries =
    sortKey === 'default'
      ? searchEntries
      : [...searchEntries].sort((left, right) => {
          const a = sortValue(left, sortKey);
          const b = sortValue(right, sortKey);
          if (a === null && b === null) return 0;
          if (a === null) return 1;
          if (b === null) return -1;
          return sortDirection === 'desc' ? b - a : a - b;
        });

  useEffect(() => {
    if (!searchGroupId && defaultGroup) setSearchGroupId(defaultGroup.id);
  }, [defaultGroup, searchGroupId]);

  useEffect(() => {
    if (!defaultGroup || defaultGroupApplied.current) return;
    defaultGroupApplied.current = true;
    setSelectedGroupId(defaultGroup.id);
  }, [defaultGroup]);

  const invalidate = () => {
    for (const key of [
      'watchlist',
      'watchlist-groups',
      'assets',
      'positions',
      'portfolio-asset',
      'swap-config',
      'reports',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
    void queryClient.invalidateQueries({ queryKey: ['trade-groups'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editing) throw new Error('No token selected');
      return updateWatchlist(editing.id, {
        thesis: thesis || null,
        bscContractAddress: bscContractAddress.trim() || null,
        ethereumContractAddress: ethereumContractAddress.trim() || null,
        groupIds: editGroupIds,
        logoUrl: logoUrl.trim() || null,
      });
    },
    onSuccess: () => {
      setDialogOpen(false);
      setEditing(null);
      setThesis('');
      setBscContractAddress('');
      setEthereumContractAddress('');
      setLogoUrl('');
      setLogoUrlText('');
      setEditGroupIds([]);
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сохранить запись')),
  });

  const searchMutation = useMutation({
    mutationFn: () => searchWatchlistToken({ chain: searchChain, address: searchAddress.trim() }),
    onSuccess: (result) => {
      setSearchResult(result);
      setSearchError(null);
      setSearchGroupId(defaultGroup?.id ?? '');
    },
    onError: (err) => {
      setSearchResult(null);
      setSearchError(toRussianError(err, 'Не удалось найти токен'));
    },
  });

  const addFromContractMutation = useMutation({
    mutationFn: () => {
      if (!searchResult) throw new Error('No token selected');
      return createWatchlistFromContract({
        chain: searchResult.chain,
        address: searchResult.address,
        groupId: effectiveSearchGroupId || undefined,
      });
    },
    onSuccess: () => {
      setSearchResult(null);
      setSearchAddress('');
      setSearchError(null);
      setAddTokenOpen(false);
      invalidate();
    },
    onError: (err) => setSearchError(toRussianError(err, 'Не удалось добавить токен')),
  });

  const createGroupMutation = useMutation({
    mutationFn: () => createWatchlistGroup({ name: groupName.trim() }),
    onSuccess: (group) => {
      setGroupDialogOpen(false);
      setGroupName('');
      setGroupError(null);
      setSelectedGroupId(group.id);
      void queryClient.invalidateQueries({ queryKey: ['watchlist-groups'] });
    },
    onError: (err) => setGroupError(toRussianError(err, 'Не удалось создать группу')),
  });

  const changeGroupsMutation = useMutation({
    mutationFn: ({ id, groupIds }: { id: string; groupIds: string[] }) =>
      updateWatchlist(id, { groupIds }),
    onSuccess: (updated) => {
      setDrawerSnapshot(updated);
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сменить группу')),
  });

  const swapMutation = useMutation({
    mutationFn: ({ id, swapEnabled }: { id: string; swapEnabled: boolean }) =>
      updateWatchlist(id, { swapEnabled }),
    onSuccess: (updated) => {
      setDrawerSnapshot(updated);
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось изменить разрешение свопов')),
  });

  const deleteGroupMutation = useMutation({
    mutationFn: (id: string) => deleteWatchlistGroup(id),
    onSuccess: (_data, id) => {
      if (selectedGroupId === id) setSelectedGroupId(null);
      void queryClient.invalidateQueries({ queryKey: ['watchlist-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить группу')),
  });

  const deleteMutation = useMutation({
    mutationFn: (entry: WatchlistEntry) => archiveWatchlist(entry.id),
    onSuccess: () => {
      closeDrawer();
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить токен')),
  });

  function openAddToken() {
    setSearchChain('bsc');
    setSearchAddress('');
    setSearchResult(null);
    setSearchGroupId(defaultGroup?.id ?? '');
    setSearchError(null);
    setAddTokenOpen(true);
  }

  function openDrawer(entry: WatchlistEntry) {
    setDrawerEntryId(entry.id);
    setDrawerSnapshot((current) => (current?.id === entry.id ? current : entry));
  }

  function closeDrawer() {
    setDrawerEntryId(null);
    setDrawerSnapshot(null);
  }

  function openEdit(entry: WatchlistEntry) {
    closeDrawer();
    setEditing(entry);
    setThesis(entry.thesis ?? '');
    setBscContractAddress(entry.bscContractAddress ?? '');
    setEthereumContractAddress(entry.ethereumContractAddress ?? '');
    setLogoUrl(entry.logoUrl ?? '');
    setLogoUrlText(entry.logoUrl?.startsWith('data:') ? '' : (entry.logoUrl ?? ''));
    setEditGroupIds(
      entry.groupIds.length > 0
        ? entry.groupIds
        : entry.groupId
          ? [entry.groupId]
          : defaultGroup
            ? [defaultGroup.id]
            : [],
    );
    setError(null);
    setDialogOpen(true);
  }

  async function handleIconFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setIconUploading(true);
    setError(null);
    try {
      setLogoUrl(await compressTokenIcon(file));
      setLogoUrlText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить иконку');
    } finally {
      setIconUploading(false);
      if (iconFileRef.current) iconFileRef.current.value = '';
    }
  }

  const groupsToRender = groups.data?.groups ?? [];
  const groupById = new Map(groupsToRender.map((group) => [group.id, group]));
  const canSearch = /^0x[0-9a-fA-F]{40}$/.test(searchAddress.trim()) && !searchMutation.isPending;
  const drawerEntry = selectDrawerEntry(entries, drawerSnapshot, drawerEntryId);
  const bscContractInvalid =
    bscContractAddress.trim() !== '' && !/^0x[0-9a-fA-F]{40}$/.test(bscContractAddress.trim());
  const ethereumContractInvalid =
    ethereumContractAddress.trim() !== '' &&
    !/^0x[0-9a-fA-F]{40}$/.test(ethereumContractAddress.trim());
  const iconInvalid = !isValidIconValue(logoUrl);
  const metadataInvalid = bscContractInvalid || ethereumContractInvalid || iconInvalid;
  const editPrimaryGroupId =
    defaultGroup && editGroupIds.includes(defaultGroup.id)
      ? defaultGroup.id
      : editing?.groupId && editGroupIds.includes(editing.groupId)
        ? editing.groupId
        : (editGroupIds[0] ?? null);

  return (
    <div className="space-y-6">
      {embedded ? null : (
        <PageHeader
          title="Токены"
          subtitle="База токенов: контракты, описание, группы и покупка из «Избранного»."
          actions={
            <>
              <Button variant="secondary" onClick={() => setGroupDialogOpen(true)}>
                Новая группа
              </Button>
              <Button onClick={openAddToken}>Добавить актив</Button>
            </>
          }
        />
      )}

      {error && !dialogOpen ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <ListToolbar
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Поиск по символу, названию, контракту или сети"
        searchAriaLabel="Поиск по базе токенов"
        searchPlacement="end"
        actions={
          embedded ? (
            <>
              <Button variant="secondary" onClick={() => setGroupDialogOpen(true)}>
                Новая группа
              </Button>
              <Button onClick={openAddToken}>Добавить актив</Button>
            </>
          ) : undefined
        }
      >
        <Select
          className="w-48"
          value={selectedGroupId ?? ''}
          onChange={(event) => setSelectedGroupId(event.target.value || null)}
          aria-label="Группа токенов"
        >
          <option value="">Все группы</option>
          {groupsToRender.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name} · {group.entryCount}
            </option>
          ))}
        </Select>
        {selectedGroupId && selectedGroupId !== defaultGroup?.id ? (
          <Button
            variant="ghost"
            className="h-10 px-3 text-zinc-500 hover:text-red-700"
            aria-label="Удалить группу"
            title="Удалить группу"
            disabled={deleteGroupMutation.isPending}
            onClick={async () => {
              const group = groupsToRender.find((item) => item.id === selectedGroupId);
              if (
                group &&
                (await confirm({
                  title: 'Удалить группу?',
                  description: `Группа «${group.name}» будет удалена. Её токены перейдут в «Основную».`,
                  confirmLabel: 'Удалить группу',
                  variant: 'danger',
                }))
              ) {
                deleteGroupMutation.mutate(group.id);
              }
            }}
          >
            <TrashIcon />
          </Button>
        ) : null}
        <TabGroup
          value={sortKey}
          onChange={setSortKey}
          ariaLabel="Сортировка базы токенов"
          options={(Object.keys(TOKEN_SORT_LABELS) as TokenSortKey[]).map((key) => ({
            value: key,
            label: TOKEN_SORT_LABELS[key],
          }))}
        />
        <Button
          variant="secondary"
          className="h-10 px-3"
          aria-label={sortDirection === 'desc' ? 'По убыванию' : 'По возрастанию'}
          title={sortDirection === 'desc' ? 'По убыванию' : 'По возрастанию'}
          disabled={sortKey === 'default'}
          onClick={() => setSortDirection((value) => (value === 'desc' ? 'asc' : 'desc'))}
        >
          {sortDirection === 'desc' ? '↓' : '↑'}
        </Button>
      </ListToolbar>

      {watchlist.isPending ? <LoadingRows rows={5} /> : null}
      {watchlist.isError ? (
        <ErrorState
          message={toRussianError(watchlist.error, 'Не удалось загрузить наблюдение')}
          onRetry={() => void watchlist.refetch()}
        />
      ) : null}

      {!watchlist.isPending && !watchlist.isError ? (
        entries.length === 0 ? (
          <Card>
            <CardTitle>Список пуст</CardTitle>
            <CardDescription>Найди токен по контракту и добавь его в группу.</CardDescription>
            <Button className="mt-4" onClick={openAddToken}>
              Добавить актив
            </Button>
          </Card>
        ) : (
          <div className="space-y-2">
            {sortedEntries.map((entry) => {
              const badges = selectGroupBadges(entry.groupIds, groupById);
              return (
                <TokenBlock
                  key={entry.id}
                  entry={entry}
                  onOpen={() => openDrawer(entry)}
                  onBuy={
                    !entry.groupId || entry.groupId === defaultGroup?.id
                      ? (asset, marketPriceUsd) => setBuyTarget({ asset, marketPriceUsd })
                      : undefined
                  }
                  realizedPnlUsd={realizedPnlByAsset.get(entry.asset.id) ?? null}
                  meta={
                    badges.names.length > 0 ? (
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {badges.names.map((name) => (
                          <Badge key={name} tone="info">
                            {name}
                          </Badge>
                        ))}
                        {badges.more > 0 ? <Badge tone="neutral">+{badges.more}</Badge> : null}
                      </span>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        )
      ) : null}

      {watchlist.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            onClick={() => void watchlist.fetchNextPage()}
            disabled={watchlist.isFetchingNextPage}
          >
            {watchlist.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
          </Button>
        </div>
      ) : null}

      <TokenDrawer
        entry={drawerEntry}
        groups={groupsToRender}
        defaultGroupId={defaultGroup?.id ?? null}
        onGroupsChange={(entry, groupIds) =>
          changeGroupsMutation.mutate({ id: entry.id, groupIds })
        }
        groupBusy={changeGroupsMutation.isPending}
        onSwapChange={(entry, swapEnabled) => swapMutation.mutate({ id: entry.id, swapEnabled })}
        swapBusy={swapMutation.isPending}
        onClose={closeDrawer}
        onEdit={openEdit}
        onDelete={async (entry) => {
          if (
            await confirm({
              title: 'Удалить токен из базы?',
              description: `${entry.asset.symbol} будет убран из Базы токенов. Транзакции и сделки с ним сохранятся.`,
              confirmLabel: 'Удалить',
              variant: 'danger',
            })
          ) {
            deleteMutation.mutate(entry);
          }
        }}
        deleteBusy={deleteMutation.isPending}
        error={error}
      />

      <Drawer
        open={groupDialogOpen}
        onClose={() => setGroupDialogOpen(false)}
        title="Новая группа"
        description="Например: Избранное, Наблюдение, Перспективные."
        footer={
          <>
            <Button variant="ghost" onClick={() => setGroupDialogOpen(false)}>
              Отмена
            </Button>
            <Button
              onClick={() => createGroupMutation.mutate()}
              disabled={createGroupMutation.isPending || !groupName.trim()}
            >
              {createGroupMutation.isPending ? 'Создаю…' : 'Создать'}
            </Button>
          </>
        }
      >
        <label className="block text-sm text-zinc-600">
          Название группы
          <Input
            className="mt-1"
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            placeholder="Наблюдение"
          />
        </label>
        {groupError ? <p className="mt-2 text-sm text-red-700">{groupError}</p> : null}
      </Drawer>

      <Drawer
        open={addTokenOpen}
        onClose={() => setAddTokenOpen(false)}
        title="Добавить токен"
        description="Найдите токен по контракту в BNB Smart Chain или Ethereum."
        footer={
          <Button variant="ghost" onClick={() => setAddTokenOpen(false)}>
            Отмена
          </Button>
        }
      >
        <div className="space-y-4">
          <div>
            <span className="block text-sm text-zinc-600">Сеть</span>
            <ChainToggle
              className="mt-1"
              value={searchChain}
              onChange={setSearchChain}
              ariaLabel="Сеть токена"
              labelClassName="inline"
            />
          </div>
          <label className="block text-sm text-zinc-600">
            Адрес контракта
            <Input
              className="mt-1 font-mono"
              aria-label="Адрес контракта"
              placeholder="0x…"
              value={searchAddress}
              onChange={(event) => {
                setSearchAddress(event.target.value);
                setSearchResult(null);
                setSearchError(null);
              }}
            />
          </label>
          <Button onClick={() => searchMutation.mutate()} disabled={!canSearch} className="w-full">
            {searchMutation.isPending ? 'Ищу…' : 'Найти'}
          </Button>
          {searchError ? <p className="text-sm text-red-700">{searchError}</p> : null}

          {searchResult ? (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TokenIcon
                    logoUrl={searchResult.logoUrl}
                    symbol={searchResult.symbol}
                    className="h-10 w-10 text-xs"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-semibold text-zinc-900">
                        {searchResult.symbol}
                      </span>
                      <Badge tone="neutral">{searchResult.chain}</Badge>
                      {searchResult.alreadyInWatchlist ? (
                        <Badge tone="info">Уже в списке</Badge>
                      ) : null}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {searchResult.name} · {searchResult.decimals} decimals ·{' '}
                      {searchResult.address.slice(0, 8)}…{searchResult.address.slice(-6)}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-lg font-semibold text-zinc-900">
                    {formatPrice(searchResult.priceUsd)}
                  </div>
                  <div className={`text-xs ${pnlTone(searchResult.change24hPct)}`}>
                    {searchResult.change24hPct ? formatPct(searchResult.change24hPct) : '24ч: —'}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-2 text-xs text-zinc-500 sm:grid-cols-2">
                <div>Капитализация: {formatUsd(searchResult.marketCapUsd)}</div>
                <div>Объём за 24 ч: {formatUsd(searchResult.volume24hUsd)}</div>
              </div>

              {!searchResult.alreadyInWatchlist ? (
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <label className="block text-sm text-zinc-600">
                    Группа
                    <Select
                      className="mt-1"
                      aria-label="Группа для токена"
                      value={effectiveSearchGroupId}
                      onChange={(event) => setSearchGroupId(event.target.value)}
                    >
                      {groupsToRender.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <Button
                    onClick={() => addFromContractMutation.mutate()}
                    disabled={addFromContractMutation.isPending || !effectiveSearchGroupId}
                  >
                    {addFromContractMutation.isPending ? 'Добавляю…' : 'Добавить в группу'}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </Drawer>

      <Drawer
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Изменить токен"
        description="Описание, иконка и контракты — карточка токена, не влияет на учёт."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Отмена
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={
                saveMutation.isPending ||
                !editing ||
                metadataInvalid ||
                iconUploading ||
                editGroupIds.length === 0
              }
            >
              {saveMutation.isPending ? 'Сохраняю…' : 'Сохранить'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="text-sm text-zinc-600">
            Актив: <span className="text-zinc-800">{editing?.asset.symbol}</span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex items-center gap-3">
              <TokenIcon
                logoUrl={logoUrl || null}
                symbol={editing?.asset.symbol ?? ''}
                className="h-12 w-12 text-sm"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-zinc-800">Иконка токена</div>
                <div className="text-xs text-zinc-500">
                  Если автоматическая иконка не загрузилась, добавьте свою.
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-3 text-xs"
                onClick={() => iconFileRef.current?.click()}
                disabled={iconUploading}
              >
                {iconUploading ? 'Загружаю…' : 'Загрузить файл'}
              </Button>
              {logoUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-8 px-3 text-xs"
                  onClick={() => {
                    setLogoUrl('');
                    setLogoUrlText('');
                  }}
                >
                  Сбросить
                </Button>
              ) : null}
            </div>
            <input
              ref={iconFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              aria-label="Файл иконки токена"
              onChange={(event) => void handleIconFile(event.target.files?.[0])}
            />
            <label className="mt-3 block text-xs text-zinc-500">
              Или ссылка CoinGecko
              <Input
                className="mt-1"
                value={logoUrlText}
                onChange={(event) => {
                  setLogoUrlText(event.target.value);
                  setLogoUrl(event.target.value.trim());
                }}
                placeholder="https://assets.coingecko.com/…"
                aria-label="Ссылка на иконку CoinGecko"
              />
            </label>
            {iconInvalid ? (
              <p className="mt-1 text-xs text-red-700">
                Загрузите PNG/JPEG/WebP или укажите ссылку CoinGecko.
              </p>
            ) : null}
          </div>
          <GroupChecklist
            groups={groupsToRender}
            value={editGroupIds}
            onChange={setEditGroupIds}
            primaryId={editPrimaryGroupId}
            disabled={saveMutation.isPending || groupsToRender.length === 0}
            label="Группы"
          />
          {editGroupIds.length === 0 ? (
            <p className="text-xs text-red-700">Выберите хотя бы одну группу.</p>
          ) : null}
          <label className="block text-sm text-zinc-600">
            Описание
            <Textarea
              className="mt-1"
              value={thesis}
              onChange={(event) => setThesis(event.target.value)}
              placeholder="Что это за токен и почему он интересен"
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Контракт BNB Smart Chain
            <Input
              className="mt-1 font-mono"
              value={bscContractAddress}
              onChange={(event) => setBscContractAddress(event.target.value)}
              placeholder="0x…"
            />
            {bscContractInvalid ? (
              <span className="mt-1 block text-xs text-red-700">
                Укажите адрес 0x… из 40 hex-символов.
              </span>
            ) : null}
          </label>
          <label className="block text-sm text-zinc-600">
            Контракт Ethereum
            <Input
              className="mt-1 font-mono"
              value={ethereumContractAddress}
              onChange={(event) => setEthereumContractAddress(event.target.value)}
              placeholder="0x…"
            />
            {ethereumContractInvalid ? (
              <span className="mt-1 block text-xs text-red-700">
                Укажите адрес 0x… из 40 hex-символов.
              </span>
            ) : null}
          </label>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </div>
      </Drawer>

      {buyTarget ? (
        <TokenTradeDrawer
          token={buyTarget.asset}
          initialMode="buy"
          marketPriceUsd={buyTarget.marketPriceUsd}
          onClose={() => setBuyTarget(null)}
          onCompleted={invalidate}
        />
      ) : null}
    </div>
  );
}
