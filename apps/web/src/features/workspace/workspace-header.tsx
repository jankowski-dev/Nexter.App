import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SearchIcon, SortIcon } from '@/components/ui/icons';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { cn } from '@/lib/utils';
import { WorkspaceMenu } from './workspace-menu';
import { WorkspaceViewToggle, type WorkspaceView } from './workspace-toolbar';

function workspaceGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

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
  const financial = useFinancialDesign();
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
  ) : financial ? (
    <div className="relative w-full lg:w-[440px]">
      <SearchIcon className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8a8a93]" />
      <Input
        type="search"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        placeholder="Введите запрос для поиска"
        aria-label="Поиск по рабочему пространству"
        className="ui-workspace-search h-12 rounded-full border-transparent bg-white pl-12 pr-5 text-[15px] shadow-[0_18px_40px_-32px_rgba(47,52,64,0.35)] placeholder:text-[#a7a3b3] focus:border-[#d8d2ff] focus:ring-4 focus:ring-[#6d4aff]/10"
      />
    </div>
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

  if (financial) {
    return (
      <div className="financial-hero flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="financial-eyebrow">Workspace</p>
          <h1 className="financial-greeting">{workspaceGreeting()}</h1>
          <p className="financial-subtitle">Задачи, заметки и доступы в одном месте.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
          {sortMenu}
          {searchInput}
        </div>
      </div>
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
