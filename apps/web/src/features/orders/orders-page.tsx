import { FilterTabs } from '@/components/ui/filter-tabs';
import { FolderIcon, SortIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { OmIcon } from '@/components/ui/om-icons';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Card, CardTitle } from '@/components/ui/card';
import { fetchAccounts, fetchTradeGroups } from '@/lib/api';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { pluralizeRu } from '@/lib/format';
import { useUi2Scope } from '@/lib/ui-v2';
import { toRussianError } from '@/lib/error-messages';
import { filterBySearch } from '@/lib/search';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import type { TradeGroupSummary } from '@nexter/contracts';
import { TradeGroupBlock } from '../trades/trades-panel';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';
import { TradingSectionLayout } from '../trading/trading-section-layout';
import { WorkspaceMenu } from '../workspace/workspace-menu';

export type OrderFilter = 'closed' | 'losing' | 'profitable';
export type OrderSort = 'date' | 'profit' | 'invested' | 'return';

export const orderFilterOptions: ReadonlyArray<{ value: OrderFilter; label: string }> = [
  { value: 'closed', label: 'Закрытые' },
  { value: 'losing', label: 'Убыточные' },
  { value: 'profitable', label: 'Прибыльные' },
];

export const orderSortOptions: ReadonlyArray<{ value: OrderSort; label: string }> = [
  { value: 'date', label: 'По дате' },
  { value: 'profit', label: 'По прибыли' },
  { value: 'invested', label: 'По инвестициям' },
  { value: 'return', label: 'По доходности' },
];

const viewTitles: Record<OrderFilter, string> = {
  closed: 'Закрытые ордера',
  losing: 'Убыточные ордера',
  profitable: 'Прибыльные ордера',
};

export async function fetchAllClosedGroups(): Promise<TradeGroupSummary[]> {
  const all: TradeGroupSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const response = await fetchTradeGroups({
      view: 'closed',
      limit: 100,
      cursor,
    });
    all.push(...response.data);
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return all;
}

function isLosing(group: TradeGroupSummary): boolean {
  return group.totalPnlUsd !== null && new Decimal(group.totalPnlUsd).lt(0);
}

function isProfitable(group: TradeGroupSummary): boolean {
  return group.totalPnlUsd !== null && new Decimal(group.totalPnlUsd).gt(0);
}

function compareDesc(left: string | null, right: string | null): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return new Decimal(right).comparedTo(left);
}

export function sortClosedGroups(
  groups: readonly TradeGroupSummary[],
  sort: OrderSort,
): TradeGroupSummary[] {
  return [...groups].sort((left, right) => {
    if (sort === 'profit') {
      return compareDesc(left.totalPnlUsd ?? '0', right.totalPnlUsd ?? '0');
    }
    if (sort === 'invested') {
      return compareDesc(left.buyUsd, right.buyUsd);
    }
    if (sort === 'return') {
      return compareDesc(left.returnPct, right.returnPct);
    }
    const leftDate = left.closedAt ?? left.openedAt;
    const rightDate = right.closedAt ?? right.openedAt;
    return (
      rightDate.localeCompare(leftDate) ||
      right.openedAt.localeCompare(left.openedAt) ||
      right.id.localeCompare(left.id)
    );
  });
}

export function OrdersPage({
  embedded = true,
  sectionTabs,
}: {
  embedded?: boolean;
  sectionTabs?: ReactNode;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const [filter, setFilter] = useState<OrderFilter>('closed');
  const [sort, setSort] = useState<OrderSort>('date');
  const [search, setSearch] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const groups = useQuery({
    queryKey: ['orders', 'closed'],
    queryFn: fetchAllClosedGroups,
    refetchInterval: 30_000,
  });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });

  const rows = useMemo(() => groups.data ?? [], [groups.data]);
  const losingRows = useMemo(() => rows.filter(isLosing), [rows]);
  const profitableRows = useMemo(() => rows.filter(isProfitable), [rows]);
  const tabRows = filter === 'closed' ? rows : filter === 'losing' ? losingRows : profitableRows;
  const visibleRows = useMemo(
    () =>
      sortClosedGroups(
        filterBySearch(tabRows, search, (group) => [
          group.asset.symbol,
          group.asset.name,
          group.notes,
          group.status,
        ]),
        sort,
      ),
    [tabRows, search, sort],
  );
  const logos = useMemo(
    () => new Map(rows.map((group) => [group.asset.id, group.asset.logoUrl] as const)),
    [rows],
  );
  const accountById = new Map((accounts.data?.accounts ?? []).map((item) => [item.id, item]));

  const openGroup = useCallback((group: TradeGroupSummary): void => {
    setSelectedGroupId(group.id);
  }, []);

  const filterTabs = (
    <FilterTabs
      value={filter}
      onChange={setFilter}
      ariaLabel="Фильтр ордеров"
      options={[
        {
          value: 'closed',
          label: 'Закрытые',
          count: rows.length,
          icon: <FolderIcon className="h-4 w-4" />,
          testId: 'orders-tab-closed',
        },
        {
          value: 'losing',
          label: 'Убыточные',
          count: losingRows.length,
          icon: <OmIcon name="arrow-down" className="h-4 w-4" />,
          testId: 'orders-tab-losing',
        },
        {
          value: 'profitable',
          label: 'Прибыльные',
          count: profitableRows.length,
          icon: <OmIcon name="arrow-up" className="h-4 w-4" />,
          testId: 'orders-tab-profitable',
        },
      ]}
    />
  );

  const headerActions = (
    <>
      <WorkspaceMenu
        label="Сортировка"
        icon={<SortIcon />}
        value={sort}
        options={orderSortOptions}
        onChange={setSort}
      />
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
    </>
  );

  const content = (
    <>
      {groups.isPending ? <LoadingRows rows={6} /> : null}
      {groups.isError ? (
        <ErrorState
          message={toRussianError(groups.error, 'Не удалось загрузить ордера')}
          onRetry={() => void groups.refetch()}
        />
      ) : null}

      {!groups.isPending && !groups.isError ? (
        signal ? (
          <Card className="st-panel st-orders-panel">
            <div className="st-panel-head">
              <div className="min-w-0">
                <h2 className="st-section-title">{viewTitles[filter]}</h2>
                <div className="st-section-sub">
                  {visibleRows.length}{' '}
                  {pluralizeRu(visibleRows.length, 'сделка', 'сделки', 'сделок')}
                  {search ? ' · найдено по запросу' : ''}
                </div>
              </div>
            </div>
            {visibleRows.length === 0 ? (
              <div className="st-empty">
                <span className="st-empty-icon" aria-hidden="true">
                  <FolderIcon className="h-5 w-5" />
                </span>
                <b>{search ? 'Ничего не найдено.' : 'Ордеров нет.'}</b>
                <span>
                  {search
                    ? 'Измените поисковый запрос или выберите другой фильтр.'
                    : 'Закрытые сделки появятся здесь после продажи.'}
                </span>
              </div>
            ) : (
              <div className="st-orders-list">
                {visibleRows.map((group) => (
                  <TradeGroupBlock
                    key={group.id}
                    group={group}
                    logos={logos}
                    onOpen={openGroup}
                    showStatus
                    showClosedDate
                    live={false}
                  />
                ))}
              </div>
            )}
          </Card>
        ) : (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>{viewTitles[filter]}</CardTitle>
              <span className="text-xs text-zinc-500">{visibleRows.length}</span>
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
                    showClosedDate
                    live={false}
                  />
                ))}
              </div>
            )}
          </Card>
        )
      ) : null}
    </>
  );

  return (
    <>
      {ui2 && embedded ? (
        <TradingSectionLayout
          pageTitle="Ордера"
          sectionTabs={sectionTabs}
          headerActions={headerActions}
          filters={filterTabs}
        >
          {content}
        </TradingSectionLayout>
      ) : (
        <div className="space-y-4">
          <PageHeader title={embedded ? 'Trading' : 'Ордера'} actions={headerActions} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0">{sectionTabs}</div>
          </div>
          {filterTabs}
          {content}
        </div>
      )}

      {selectedGroupId ? (
        <TradeGroupDrawer
          groupId={selectedGroupId}
          accounts={accountById}
          onClose={() => setSelectedGroupId(null)}
        />
      ) : null}
    </>
  );
}
