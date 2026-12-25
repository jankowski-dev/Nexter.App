import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SortIcon } from '@/components/ui/icons';
import { useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { cn } from '@/lib/utils';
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
}: {
  search: string;
  onSearch: (value: string) => void;
  sorts?: ReadonlyArray<{ value: TSort; label: string }>;
  sort?: TSort;
  onSort?: (value: TSort) => void;
  view?: WorkspaceView;
  onView?: (value: WorkspaceView) => void;
}) {
  const studio = useStudioDesign();
  const ui2 = useUi2Scope();
  const sortMenu =
    sorts && sort !== undefined && onSort ? (
      <WorkspaceMenu
        label="Сортировка"
        icon={<SortIcon />}
        value={sort}
        options={sorts}
        onChange={onSort}
      />
    ) : null;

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
