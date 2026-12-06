import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SearchIcon } from '@/components/ui/icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';

function workspaceGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

export function WorkspaceHeader<TFilter extends string, TSort extends string>({
  search,
  onSearch,
  filters,
  filter,
  onFilter,
  sorts,
  sort,
  onSort,
}: {
  search: string;
  onSearch: (value: string) => void;
  filters?: ReadonlyArray<{ value: TFilter; label: string }>;
  filter?: TFilter;
  onFilter?: (value: TFilter) => void;
  sorts?: ReadonlyArray<{ value: TSort; label: string }>;
  sort?: TSort;
  onSort?: (value: TSort) => void;
}) {
  const studio = useStudioDesign();
  const financial = useFinancialDesign();

  const searchInput = financial ? (
    <div className="relative w-full lg:w-[440px]">
      <SearchIcon className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8a8a93]" />
      <Input
        type="search"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        placeholder="Введите запрос для поиска"
        aria-label="Поиск по рабочему пространству"
        className="h-12 rounded-full border-transparent bg-white pl-12 pr-5 text-[15px] shadow-[0_18px_40px_-32px_rgba(47,52,64,0.35)] placeholder:text-[#a7a3b3] focus:border-[#d8d2ff] focus:ring-4 focus:ring-[#6d4aff]/10"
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
        'h-10 w-full',
        studio ? 'sm:w-[320px] xl:w-[340px] 2xl:w-[420px]' : 'sm:w-[420px]',
        studio && 'rounded-full border-zinc-200/70 bg-white px-5 shadow-sm',
      )}
    />
  );

  if (financial) {
    return (
      <div className="financial-hero flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="financial-eyebrow">Рабочее пространство</p>
          <h1 className="financial-greeting">{workspaceGreeting()}</h1>
          <p className="financial-subtitle">Задачи, заметки и доступы в одном месте.</p>
        </div>
        {searchInput}
      </div>
    );
  }

  if (studio) {
    return (
      <PageHeader
        title="Рабочее пространство"
        actions={
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            {filters && filter !== undefined && onFilter ? (
              <SegmentedControl
                value={filter}
                onChange={onFilter}
                options={filters}
                ariaLabel="Фильтр"
                role="tablist"
                size="sm"
                variant="studio"
                className="h-10"
                buttonClassName="h-8 px-2.5"
              />
            ) : null}
            {sorts && sort !== undefined && onSort ? (
              <SegmentedControl
                value={sort}
                onChange={onSort}
                options={sorts}
                ariaLabel="Сортировка"
                role="tablist"
                size="sm"
                variant="studio"
                className="h-10"
                buttonClassName="h-8 px-2.5"
              />
            ) : null}
            {searchInput}
          </div>
        }
      />
    );
  }

  return <PageHeader title="Рабочее пространство" actions={searchInput} />;
}
