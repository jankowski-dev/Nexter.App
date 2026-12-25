import { Badge } from '@/components/ui/badge';
import { ChainToggle } from '@/components/chain-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { SearchIcon, SortIcon, TrashIcon } from '@/components/ui/icons';
import { TokenIcon } from '@/components/token-icon';
import { selectDrawerEntry } from './drawer-entry';
import { GroupChecklist } from './group-checklist';
import { TokenBlock, TokenMetricsHeader, tokenNetworkLabel } from './token-block';
import { TokenGroupTabs } from './token-groups';
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { WorkspaceToolbar } from '../workspace/workspace-toolbar';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { TradingSectionLayout } from '../trading/trading-section-layout';
import {
  archiveWatchlist,
  createWatchlistFromContract,
  createWatchlistGroup,
  deleteWatchlistGroup,
  fetchPortfolioTokenSummaries,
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
import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Asset, WatchlistEntry, WatchlistTokenSearchResult } from '@nexter/contracts';
import { TokenDrawer } from './token-drawer';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { useRuntimeSettings } from '../settings/use-settings';
import {
  fmtCap,
  fmtPrice,
  num,
  SignalIcon,
  SignalPageFrame,
  SignalSearchInput,
  SignalTokenAvatar,
  tokenColor,
} from '../trading/signal-trading-ui';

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

type TokenSortKey = 'default' | 'marketCap' | 'change24h' | 'symbol';

const TOKEN_SORT_LABELS: Record<TokenSortKey, string> = {
  default: 'По умолчанию',
  marketCap: 'Капитализация',
  change24h: '24ч',
  symbol: 'По тикеру',
};

function sortValue(entry: WatchlistEntry, key: Exclude<TokenSortKey, 'default'>): number | null {
  const raw = key === 'marketCap' ? entry.marketCapUsd : entry.change24hPct;
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

const WatchlistTokenRow = memo(function WatchlistTokenRow({
  entry,
  canBuy,
  onOpen,
  onBuy,
}: {
  entry: WatchlistEntry;
  canBuy: boolean;
  onOpen: (entry: WatchlistEntry) => void;
  onBuy: (asset: Asset, marketPriceUsd: string | null) => void;
}) {
  return (
    <TokenBlock
      entry={entry}
      onOpen={() => onOpen(entry)}
      onBuy={canBuy ? (asset, marketPriceUsd) => onBuy(asset, marketPriceUsd) : undefined}
    />
  );
});

export function WatchlistPage({
  embedded = false,
  sectionTabs,
}: {
  embedded?: boolean;
  sectionTabs?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<TokenSortKey>(signal ? 'marketCap' : 'default');
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null | undefined>(undefined);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WatchlistEntry | null>(null);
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
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupError, setGroupError] = useState<string | null>(null);
  const [addTokenOpen, setAddTokenOpen] = useState(false);
  const [searchChain, setSearchChain] = useState<'bsc' | 'ethereum'>('bsc');
  const [searchAddress, setSearchAddress] = useState('');
  const [searchResult, setSearchResult] = useState<WatchlistTokenSearchResult | null>(null);
  const [searchGroupIds, setSearchGroupIds] = useState<string[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runtime = useRuntimeSettings();

  const groups = useQuery({ queryKey: ['watchlist-groups'], queryFn: fetchWatchlistGroups });
  const portfolioSummaries = useQuery({
    queryKey: ['portfolio-token-summaries'],
    queryFn: fetchPortfolioTokenSummaries,
    staleTime: 30_000,
    enabled: signal,
  });
  const defaultGroup = groups.data?.groups.find((group) => group.isDefault);
  const effectiveGroupId =
    selectedGroupId === undefined ? (defaultGroup?.id ?? null) : selectedGroupId;
  const effectiveSearchGroupIds =
    searchGroupIds.length > 0 ? searchGroupIds : defaultGroup ? [defaultGroup.id] : [];

  const watchlist = useInfiniteQuery({
    queryKey: ['watchlist', effectiveGroupId],
    queryFn: ({ pageParam }) =>
      fetchWatchlist(false, pageParam ?? undefined, effectiveGroupId ?? undefined),
    enabled: groups.isSuccess || groups.isError,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    refetchInterval: runtime.watchlistPollSeconds * 1000,
  });
  const entries = useMemo(
    () => watchlist.data?.pages.flatMap((page) => page.data) ?? [],
    [watchlist.data],
  );
  const searchEntries = useMemo(
    () =>
      filterBySearch(entries, search, (entry) => [
        entry.asset.symbol,
        entry.asset.name,
        entry.asset.contractAddress,
        entry.asset.chainCode,
        entry.bscContractAddress,
        entry.ethereumContractAddress,
        entry.thesis,
      ]),
    [entries, search],
  );
  const sortedEntries = useMemo(
    () =>
      sortKey === 'default'
        ? searchEntries
        : sortKey === 'symbol'
          ? [...searchEntries].sort((left, right) =>
              left.asset.symbol.localeCompare(right.asset.symbol),
            )
          : [...searchEntries].sort((left, right) => {
              const a = sortValue(left, sortKey);
              const b = sortValue(right, sortKey);
              if (a === null && b === null) return 0;
              if (a === null) return 1;
              if (b === null) return -1;
              return sortDirection === 'desc' ? b - a : a - b;
            }),
    [searchEntries, sortKey, sortDirection],
  );

  function changeSort(next: TokenSortKey): void {
    if (next === 'default') {
      setSortKey('default');
      setSortDirection('desc');
      return;
    }
    if (next === sortKey) {
      setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'));
      return;
    }
    setSortKey(next);
    setSortDirection('desc');
  }

  const sortOptions = (Object.keys(TOKEN_SORT_LABELS) as TokenSortKey[]).map((key) => ({
    value: key,
    label:
      key === sortKey && key !== 'default'
        ? `${TOKEN_SORT_LABELS[key]} ${sortDirection === 'desc' ? '↓' : '↑'}`
        : TOKEN_SORT_LABELS[key],
  }));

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
        bscContractAddress: bscContractAddress.trim() || null,
        ethereumContractAddress: ethereumContractAddress.trim() || null,
        logoUrl: logoUrl.trim() || null,
      });
    },
    onSuccess: () => {
      setDialogOpen(false);
      setEditing(null);
      setBscContractAddress('');
      setEthereumContractAddress('');
      setLogoUrl('');
      setLogoUrlText('');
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
      setSearchGroupIds(defaultGroup ? [defaultGroup.id] : []);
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
        groupIds: effectiveSearchGroupIds,
      });
    },
    onSuccess: () => {
      setSearchResult(null);
      setSearchAddress('');
      setSearchError(null);
      setSearchGroupIds(defaultGroup ? [defaultGroup.id] : []);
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
      if (effectiveGroupId === id) setSelectedGroupId(null);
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
    setSearchGroupIds(defaultGroup ? [defaultGroup.id] : []);
    setSearchError(null);
    setAddTokenOpen(true);
  }

  const openDrawer = useCallback((entry: WatchlistEntry) => {
    setDrawerEntryId(entry.id);
    setDrawerSnapshot((current) => (current?.id === entry.id ? current : entry));
  }, []);
  const buyEntry = useCallback((asset: Asset, marketPriceUsd: string | null) => {
    setBuyTarget({ asset, marketPriceUsd });
  }, []);

  function closeDrawer() {
    setDrawerEntryId(null);
    setDrawerSnapshot(null);
  }

  function openEdit(entry: WatchlistEntry) {
    closeDrawer();
    setEditing(entry);
    setBscContractAddress(entry.bscContractAddress ?? '');
    setEthereumContractAddress(entry.ethereumContractAddress ?? '');
    setLogoUrl(entry.logoUrl ?? '');
    setLogoUrlText(entry.logoUrl?.startsWith('data:') ? '' : (entry.logoUrl ?? ''));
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
  const canSearch = /^0x[0-9a-fA-F]{40}$/.test(searchAddress.trim()) && !searchMutation.isPending;
  const drawerEntry = selectDrawerEntry(entries, drawerSnapshot, drawerEntryId);
  const bscContractInvalid =
    bscContractAddress.trim() !== '' && !/^0x[0-9a-fA-F]{40}$/.test(bscContractAddress.trim());
  const ethereumContractInvalid =
    ethereumContractAddress.trim() !== '' &&
    !/^0x[0-9a-fA-F]{40}$/.test(ethereumContractAddress.trim());
  const iconInvalid = !isValidIconValue(logoUrl);
  const metadataInvalid = bscContractInvalid || ethereumContractInvalid || iconInvalid;

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
      <WorkspaceMenu
        label="Сортировка"
        icon={<SortIcon />}
        value={sortKey}
        options={sortOptions}
        onChange={changeSort}
      />
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Введите запрос для поиска"
        aria-label="Поиск по базе токенов"
        className={
          studio
            ? 'h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[300px] xl:w-[340px] 2xl:w-[380px]'
            : 'h-9 w-full sm:w-[360px]'
        }
      />
    </div>
  );

  const tabActions = (
    <>
      <Button variant="secondary" onClick={() => setGroupDialogOpen(true)}>
        Новая группа
      </Button>
      <Button onClick={openAddToken}>Новый актив</Button>
    </>
  );

  function prefetchGroup(groupId: string | null) {
    if (groupId === effectiveGroupId) return;
    void queryClient.prefetchInfiniteQuery({
      queryKey: ['watchlist', groupId],
      queryFn: ({ pageParam }) =>
        fetchWatchlist(false, pageParam ?? undefined, groupId ?? undefined),
      initialPageParam: null as string | null,
      staleTime: 30_000,
    });
  }

  const filterRow = (
    <>
      <TokenGroupTabs
        groups={groupsToRender}
        value={effectiveGroupId}
        onChange={(value) => setSelectedGroupId(value)}
        onIntent={prefetchGroup}
      />
      {effectiveGroupId && effectiveGroupId !== defaultGroup?.id ? (
        <Button
          variant="ghost"
          className="h-9 px-3 text-zinc-500 hover:text-red-700"
          aria-label="Удалить группу"
          title="Удалить группу"
          disabled={deleteGroupMutation.isPending}
          onClick={async () => {
            const group = groupsToRender.find((item) => item.id === effectiveGroupId);
            if (
              group &&
              (await confirm({
                title: 'Удалить группу?',
                description: `Группа «${group.name}» будет удалена. Токены останутся в других группах; токены без других групп перейдут в «Избранное».`,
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
    </>
  );

  const content = (
    <>
      {error && !dialogOpen ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {watchlist.isPending ? <LoadingRows rows={5} /> : null}
      {watchlist.isError ? (
        <ErrorState
          message={toRussianError(watchlist.error, 'Не удалось загрузить наблюдение')}
          onRetry={() => void watchlist.refetch()}
        />
      ) : null}

      {!watchlist.isPending && !watchlist.isError ? (
        entries.length === 0 ? (
          signal ? (
            <Card className="st-panel st-empty-panel">
              <div className="st-empty">
                <span className="st-empty-icon" aria-hidden="true">
                  <SearchIcon className="h-5 w-5" />
                </span>
                <b>Список пуст</b>
                <span>Найди токен по контракту и добавь его в группу.</span>
                <Button className="mt-2 h-9 px-3.5 text-xs" onClick={openAddToken}>
                  Новый актив
                </Button>
              </div>
            </Card>
          ) : (
            <Card>
              <CardTitle>Список пуст</CardTitle>
              <CardDescription>Найди токен по контракту и добавь его в группу.</CardDescription>
              <Button className="mt-4" onClick={openAddToken}>
                Новый актив
              </Button>
            </Card>
          )
        ) : signal ? (
          <Card className="st-panel st-token-panel">
            <div className="st-token-head" aria-hidden="true">
              <span>Токен</span>
              <span>Цена</span>
              <span>24ч</span>
              <span className="st-token-col-7d">7д</span>
              <span className="st-token-col-30d">30д</span>
              <span className="st-token-col-90d">3 мес</span>
              <span>1г / кап.</span>
              <span />
            </div>
            <div className="st-token-list">
              {sortedEntries.map((entry) => {
                return (
                  <WatchlistTokenRow
                    key={entry.id}
                    entry={entry}
                    canBuy={!entry.groupId || entry.groupId === defaultGroup?.id}
                    onOpen={openDrawer}
                    onBuy={buyEntry}
                  />
                );
              })}
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            <div className="flex justify-end px-2.5">
              <TokenMetricsHeader />
            </div>
            <div className="space-y-2">
              {sortedEntries.map((entry) => {
                return (
                  <WatchlistTokenRow
                    key={entry.id}
                    entry={entry}
                    canBuy={!entry.groupId || entry.groupId === defaultGroup?.id}
                    onOpen={openDrawer}
                    onBuy={buyEntry}
                  />
                );
              })}
            </div>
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
    </>
  );

  const signalSortValue =
    sortKey === 'marketCap'
      ? sortDirection === 'desc'
        ? 'cap_desc'
        : 'cap_asc'
      : sortKey === 'change24h'
        ? 'change_desc'
        : sortKey === 'symbol'
          ? 'symbol'
          : 'cap_desc';

  function changeSignalSort(value: string): void {
    if (value === 'cap_desc') {
      setSortKey('marketCap');
      setSortDirection('desc');
    } else if (value === 'cap_asc') {
      setSortKey('marketCap');
      setSortDirection('asc');
    } else if (value === 'change_desc') {
      setSortKey('change24h');
      setSortDirection('desc');
    } else if (value === 'symbol') {
      setSortKey('symbol');
      setSortDirection('desc');
    }
  }

  const signalPortfolioSymbols = new Set(
    (portfolioSummaries.data?.data ?? []).map((item) => item.asset.symbol),
  );
  const signalAllCount = groupsToRender.reduce(
    (total, group) => total + (group.entryCount || 0),
    0,
  );

  const signalPage = (
    <SignalPageFrame active="tokens" title="Токены">
      <div className="fa-toolbar">
        <div className="fa-pill-row">
          <button
            type="button"
            className={`fa-pill${effectiveGroupId === null ? ' active' : ''}`}
            onClick={() => setSelectedGroupId(null)}
            aria-pressed={effectiveGroupId === null}
          >
            Все<span className="c">{signalAllCount}</span>
          </button>
          {groupsToRender.map((group) => (
            <button
              key={group.id}
              type="button"
              className={`fa-pill${effectiveGroupId === group.id ? ' active' : ''}`}
              onClick={() => setSelectedGroupId(group.id)}
              aria-pressed={effectiveGroupId === group.id}
            >
              {group.name}
              <span className="c">{group.entryCount}</span>
            </button>
          ))}
          {effectiveGroupId && effectiveGroupId !== defaultGroup?.id ? (
            <button
              type="button"
              className="fa-btn sm icon"
              aria-label="Удалить группу"
              title="Удалить группу"
              disabled={deleteGroupMutation.isPending}
              onClick={async () => {
                const group = groupsToRender.find((item) => item.id === effectiveGroupId);
                if (
                  group &&
                  (await confirm({
                    title: 'Удалить группу?',
                    description: `Группа «${group.name}» будет удалена. Токены останутся в других группах; токены без других групп перейдут в «Избранное».`,
                    confirmLabel: 'Удалить группу',
                    variant: 'danger',
                  }))
                ) {
                  deleteGroupMutation.mutate(group.id);
                }
              }}
            >
              <SignalIcon name="trash" size={14} />
            </button>
          ) : null}
        </div>
        <span className="fa-spacer" />
        <SignalSearchInput
          value={search}
          onChange={setSearch}
          placeholder="Поиск токена или контракта…"
          ariaLabel="Поиск по базе токенов"
        />
        <select
          className="fa-select"
          aria-label="Сортировка токенов"
          value={signalSortValue}
          onChange={(event) => changeSignalSort(event.target.value)}
        >
          <option value="cap_desc">По капитализации</option>
          <option value="cap_asc">Капитализация ↑</option>
          <option value="change_desc">По росту 24ч</option>
          <option value="symbol">По тикеру</option>
        </select>
        <button type="button" className="fa-btn sm" onClick={() => setGroupDialogOpen(true)}>
          Новая группа
        </button>
        <button type="button" className="fa-btn sm primary" onClick={openAddToken}>
          <SignalIcon name="plus" size={13} /> Новый актив
        </button>
      </div>

      {error && !dialogOpen ? (
        <div className="fa-inline-note warn" role="alert">
          <SignalIcon name="info" size={14} />
          <span>{error}</span>
        </div>
      ) : null}

      {watchlist.isPending ? (
        <section className="fa-card" style={{ padding: '10px 8px' }}>
          <div className="fa-empty">Загрузка токенов…</div>
        </section>
      ) : watchlist.isError ? (
        <section className="fa-card" style={{ padding: '10px 8px' }}>
          <div className="fa-empty" role="alert">
            <b>Не удалось загрузить наблюдение</b>
            {toRussianError(watchlist.error, 'Повторите позже')}{' '}
            <button type="button" className="text-link" onClick={() => void watchlist.refetch()}>
              Повторить
            </button>
          </div>
        </section>
      ) : (
        <section className="fa-card" style={{ padding: '10px 8px' }}>
          <div className="fa-token-row head">
            <span />
            <span>Токен</span>
            <span>Цена</span>
            <span>24ч</span>
            <span className="col-7d">7д</span>
            <span>30д</span>
            <span className="col-90d">3 мес</span>
            <span>1г / кап.</span>
            <span />
          </div>
          {sortedEntries.length === 0 ? (
            <div className="fa-empty">
              <b>Токены не найдены</b>
              Измените группу или поисковый запрос.
            </div>
          ) : (
            sortedEntries.map((entry) => {
              const symbol = entry.asset.symbol;
              const inPortfolio = signalPortfolioSymbols.has(symbol);
              const change24 = num(entry.change24hPct);
              const change7 = num(entry.change7dPct);
              const change30 = num(entry.change30dPct);
              const change90 = num(entry.change90dPct);
              const change1yRaw = entry.change1yPct;
              const canBuy = !entry.groupId || entry.groupId === defaultGroup?.id;
              const trendClass = (value: number) => (value >= 0 ? 'pos' : 'neg');
              return (
                <div
                  key={entry.id}
                  className="fa-token-row"
                  data-testid={`token-block-${symbol}`}
                  role="group"
                  tabIndex={0}
                  aria-label={`Токен ${symbol}: открыть карточку`}
                  onClick={() => openDrawer(entry)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openDrawer(entry);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <SignalTokenAvatar symbol={symbol} color={tokenColor(symbol)} />
                  <button
                    type="button"
                    className="t-main"
                    onClick={(event) => {
                      event.stopPropagation();
                      openDrawer(entry);
                    }}
                  >
                    <span>
                      <b>
                        {symbol}{' '}
                        <span style={{ fontWeight: 400, color: 'var(--muted)' }}>
                          {entry.asset.name}
                        </span>
                      </b>
                      <small>
                        {tokenNetworkLabel(entry.asset.chainCode)}
                        {inPortfolio ? ' · в портфеле' : ''}
                      </small>
                    </span>
                  </button>
                  <span className="fa-num">
                    {entry.priceUsd !== null ? `${fmtPrice(num(entry.priceUsd))} $` : '—'}
                  </span>
                  <span className={`fa-num ${trendClass(change24)}`}>
                    {entry.change24hPct !== null
                      ? `${change24 >= 0 ? '+' : '−'}${Math.abs(change24).toFixed(2).replace('.', ',')}%`
                      : '—'}
                  </span>
                  <span className={`fa-num col-7d ${trendClass(change7)}`}>
                    {entry.change7dPct !== null
                      ? `${change7 >= 0 ? '+' : '−'}${Math.abs(change7).toFixed(2).replace('.', ',')}%`
                      : '—'}
                  </span>
                  <span className={`fa-num ${trendClass(change30)}`}>
                    {entry.change30dPct !== null
                      ? `${change30 >= 0 ? '+' : '−'}${Math.abs(change30).toFixed(2).replace('.', ',')}%`
                      : '—'}
                  </span>
                  <span className={`fa-num col-90d ${trendClass(change90)}`}>
                    {entry.change90dPct !== null
                      ? `${change90 >= 0 ? '+' : '−'}${Math.abs(change90).toFixed(2).replace('.', ',')}%`
                      : '—'}
                  </span>
                  <span className="fa-num">
                    <b>
                      {change1yRaw !== null
                        ? `${num(change1yRaw) >= 0 ? '+' : '−'}${Math.abs(num(change1yRaw)).toFixed(1).replace('.', ',')}%`
                        : '—'}
                    </b>
                    <small style={{ display: 'block', color: 'var(--muted)', fontSize: '10.5px' }}>
                      {entry.marketCapUsd !== null ? fmtCap(num(entry.marketCapUsd)) : '—'}
                    </small>
                  </span>
                  <span className="buy-cell">
                    {canBuy ? (
                      <button
                        type="button"
                        className="fa-btn sm primary"
                        aria-label={`Купить ${symbol}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          buyEntry(entry.asset, entry.priceUsd);
                        }}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        Купить
                      </button>
                    ) : null}
                  </span>
                </div>
              );
            })
          )}
        </section>
      )}

      {watchlist.hasNextPage ? (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="fa-btn sm"
            onClick={() => void watchlist.fetchNextPage()}
            disabled={watchlist.isFetchingNextPage}
          >
            {watchlist.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
          </button>
        </div>
      ) : null}

      {groupsToRender.length > 0 ? (
        <div className="fa-grid-4">
          {groupsToRender.map((group) => (
            <div key={group.id} className="fa-kpi">
              <small>{group.name}</small>
              <b>{group.entryCount}</b>
              <span className="sub">Группа watchlist</span>
            </div>
          ))}
        </div>
      ) : null}
    </SignalPageFrame>
  );

  return (
    <>
      {signal ? (
        signalPage
      ) : ui2 && embedded ? (
        <TradingSectionLayout
          pageTitle="Токены"
          sectionTabs={sectionTabs}
          headerActions={headerActions}
          tabActions={tabActions}
          filters={filterRow}
        >
          {content}
        </TradingSectionLayout>
      ) : (
        <div className="space-y-4">
          <PageHeader title={embedded ? 'Trading' : 'Токены'} actions={headerActions} />
          <WorkspaceToolbar sectionTabs={sectionTabs} action={tabActions} />
          <div className="flex flex-wrap items-center gap-2">{filterRow}</div>
          {content}
        </div>
      )}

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
        onBuy={(entry) => {
          closeDrawer();
          setBuyTarget({ asset: entry.asset, marketPriceUsd: entry.priceUsd });
        }}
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
        <div className="st-drawer-form">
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
        </div>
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
        <div className="st-drawer-form space-y-4">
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
                <div className="mt-4 space-y-3">
                  <GroupChecklist
                    groups={groupsToRender}
                    value={effectiveSearchGroupIds}
                    onChange={setSearchGroupIds}
                    disabled={addFromContractMutation.isPending || groupsToRender.length === 0}
                    label="Группы"
                  />
                  <Button
                    onClick={() => addFromContractMutation.mutate()}
                    disabled={
                      addFromContractMutation.isPending || effectiveSearchGroupIds.length === 0
                    }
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
        description="Иконка и контракты — карточка токена, не влияет на учёт."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Отмена
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || !editing || metadataInvalid || iconUploading}
            >
              {saveMutation.isPending ? 'Сохраняю…' : 'Сохранить'}
            </Button>
          </>
        }
      >
        <div className="st-drawer-form space-y-3">
          <div className="text-sm text-zinc-600">
            Актив: <span className="text-zinc-800">{editing?.asset.symbol}</span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
            <div className="flex items-center gap-3">
              <TokenIcon
                logoUrl={logoUrl || null}
                symbol={editing?.asset.symbol ?? ''}
                className="h-10 w-10 shrink-0 text-xs"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-zinc-800">Иконка</div>
                <div className="truncate text-[11px] text-zinc-500">
                  PNG/JPEG/WebP или ссылка CoinGecko
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={() => iconFileRef.current?.click()}
                  disabled={iconUploading}
                >
                  {iconUploading ? 'Загружаю…' : 'Загрузить'}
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
            </div>
            <input
              ref={iconFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              aria-label="Файл иконки токена"
              onChange={(event) => void handleIconFile(event.target.files?.[0])}
            />
            <Input
              className="mt-2 h-9 font-mono text-xs"
              value={logoUrlText}
              onChange={(event) => {
                setLogoUrlText(event.target.value);
                setLogoUrl(event.target.value.trim());
              }}
              placeholder="https://assets.coingecko.com/…"
              aria-label="Ссылка на иконку CoinGecko"
            />
            {iconInvalid ? (
              <p className="mt-1 text-xs text-red-700">
                Загрузите PNG/JPEG/WebP или укажите ссылку CoinGecko.
              </p>
            ) : null}
          </div>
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
    </>
  );
}
