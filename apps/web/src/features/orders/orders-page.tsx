import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Card, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fetchAccounts, fetchAssets, fetchTradeGroups } from '@/lib/api';
import { useStudioDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import { filterBySearch } from '@/lib/search';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { TradeGroupSummary, TradeGroupView } from '@nexter/contracts';
import { TradeGroupBlock } from '../trades/trades-panel';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';

export const orderFilterOptions: ReadonlyArray<{ value: TradeGroupView; label: string }> = [
  { value: 'active', label: 'Активные' },
  { value: 'closed', label: 'Закрытые' },
  { value: 'losing', label: 'Убыточные' },
  { value: 'profitable', label: 'Прибыльные' },
];

const viewTitles: Record<TradeGroupView, string> = {
  active: 'Активные ордера',
  closed: 'Закрытые ордера',
  losing: 'Убыточные ордера',
  profitable: 'Прибыльные ордера',
};

export function OrdersPage({
  embedded = true,
  sectionTabs,
}: {
  embedded?: boolean;
  sectionTabs?: ReactNode;
}) {
  const studio = useStudioDesign();
  const [view, setView] = useState<TradeGroupView>('active');
  const [search, setSearch] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const groups = useInfiniteQuery({
    queryKey: ['orders', view, search],
    queryFn: ({ pageParam }) =>
      fetchTradeGroups({
        view,
        search: search.trim() || undefined,
        limit: 25,
        cursor: pageParam ?? undefined,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    refetchInterval: 30_000,
  });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets });

  const rows = useMemo(() => groups.data?.pages.flatMap((page) => page.data) ?? [], [groups.data]);
  const visibleRows = filterBySearch(rows, search, (group) => [
    group.asset.symbol,
    group.asset.name,
    group.notes,
    group.status,
  ]);
  const logos = useMemo(
    () => new Map(rows.map((group) => [group.asset.id, group.asset.logoUrl] as const)),
    [rows],
  );
  const accountById = new Map((accounts.data?.accounts ?? []).map((item) => [item.id, item]));
  const assetById = new Map((assets.data?.assets ?? []).map((item) => [item.id, item]));

  function openGroup(group: TradeGroupSummary): void {
    setSelectedGroupId(group.id);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={embedded ? 'Trading' : 'Ордера'}
        actions={
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Введите запрос для поиска"
            aria-label="Поиск по ордерам"
            className={
              studio
                ? 'h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[320px] xl:w-[360px]'
                : 'h-9 w-full sm:w-[380px]'
            }
          />
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          value={view}
          onChange={setView}
          options={orderFilterOptions}
          ariaLabel="Фильтр ордеров"
          role="tablist"
        />
        <span className="text-xs text-zinc-500">
          {visibleRows.length}
          {groups.hasNextPage ? '+' : ''} шт.
        </span>
      </div>

      {groups.isPending ? <LoadingRows rows={6} /> : null}
      {groups.isError ? (
        <ErrorState
          message={toRussianError(groups.error, 'Не удалось загрузить ордера')}
          onRetry={() => void groups.refetch()}
        />
      ) : null}

      {!groups.isPending && !groups.isError ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{viewTitles[view]}</CardTitle>
            <span className="text-xs text-zinc-500">
              {visibleRows.length}
              {groups.hasNextPage ? '+' : ''}
            </span>
          </div>
          {visibleRows.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-600">
              {search ? 'Ничего не найдено.' : 'Ордеров нет.'}
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {visibleRows.map((group) => (
                <TradeGroupBlock
                  key={group.id}
                  group={group}
                  logos={logos}
                  onOpen={openGroup}
                  showStatus
                  showClosedDate={group.status === 'closed'}
                />
              ))}
            </div>
          )}
          {groups.hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                onClick={() => void groups.fetchNextPage()}
                disabled={groups.isFetchingNextPage}
              >
                {groups.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {selectedGroupId ? (
        <TradeGroupDrawer
          groupId={selectedGroupId}
          accounts={accountById}
          assets={assetById}
          onClose={() => setSelectedGroupId(null)}
        />
      ) : null}
    </div>
  );
}
