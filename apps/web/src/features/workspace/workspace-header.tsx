import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SearchIcon, SortIcon } from '@/components/ui/icons';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import { WorkspaceMenu } from './workspace-menu';
import { WorkspaceViewToggle, type WorkspaceView } from './workspace-toolbar';

export function WorkspaceHeader<TSort extends string>({
  search,
  onSearch,
  sorts,
  sort,
  onSort,
  view,
  onView,
  filter,
}: {
  search: string;
  onSearch: (value: string) => void;
  sorts?: ReadonlyArray<{ value: TSort; label: string }>;
  sort?: TSort;
  onSort?: (value: TSort) => void;
  view?: WorkspaceView;
  onView?: (value: WorkspaceView) => void;
  filter?: ReactNode;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const sortMenu =
    sorts && sort !== undefined && onSort ? (
      <WorkspaceMenu
        label="Сортировка"
        icon={<SortIcon />}
        value={sort}
        options={sorts}
        onChange={onSort}
        className={signal ? 'ws-menu' : undefined}
      />
    ) : null;

  if (signal) {
    return (
      <div className="ws-head">
        <h1 className="ws-title">Workspace</h1>
        <div className="ws-head-actions">
          {filter ? <div className="ws-head-filter">{filter}</div> : null}
          {sortMenu}
          {view && onView ? <WorkspaceViewToggle value={view} onChange={onView} /> : null}
          <label className="ws-search">
            <SearchIcon className="h-4 w-4" />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Введите запрос для поиска"
              aria-label="Поиск по рабочему пространству"
              autoComplete="off"
            />
          </label>
        </div>
      </div>
    );
  }

  const searchInput = ui2 ? (
    <Input
      type="search"
      value={search}
      onChange={(event) => onSearch(event.target.value)}
      placeholder="Введите запрос для поиска"
      aria-label="Поиск по рабочему пространству"
      className="ui-workspace-search h-9 w-full sm:w-[320px] xl:w-[360px]"
    />
  ) : (
    <Input
      type="search"
      value={search}
      onChange={(event) => onSearch(event.target.value)}
      placeholder="Введите запрос для поиска"
      aria-label="Поиск по рабочему пространству"
      className={cn(
        'ui-workspace-search h-10 w-full',
        studio ? 'sm:w-[320px] xl:w-[340px] 2xl:w-[420px]' : 'sm:w-[420px]',
        studio && 'rounded-full border-zinc-200/70 bg-white px-5 shadow-sm',
      )}
    />
  );

  if (ui2) {
    return (
      <PageHeader
        title="Workspace"
        actions={
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            {sortMenu}
            {searchInput}
          </div>
        }
      />
    );
  }

  if (studio) {
    return (
      <PageHeader
        title="Workspace"
        actions={
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            {sortMenu}
            {view && onView ? <WorkspaceViewToggle value={view} onChange={onView} /> : null}
            {searchInput}
          </div>
        }
      />
    );
  }

  return (
    <PageHeader
      title="Workspace"
      actions={
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
          {sortMenu}
          {searchInput}
        </div>
      }
    />
  );
}
