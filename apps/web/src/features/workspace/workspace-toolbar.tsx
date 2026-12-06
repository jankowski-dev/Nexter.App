import { GridIcon, ListIcon } from '@/components/ui/icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export type WorkspaceView = 'list' | 'grid';

export function WorkspaceViewToggle({
  value,
  onChange,
}: {
  value: WorkspaceView;
  onChange: (value: WorkspaceView) => void;
}) {
  const studio = useStudioDesign();
  return (
    <div
      role="group"
      aria-label="Вид отображения"
      className={cn(
        'flex items-center gap-1 p-1',
        studio
          ? 'rounded-full border border-zinc-200/70 bg-white shadow-sm'
          : 'rounded-xl bg-zinc-100',
      )}
    >
      <button
        type="button"
        aria-label="Список"
        aria-pressed={value === 'list'}
        title="Список"
        onClick={() => onChange('list')}
        className={cn(
          'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
          value === 'list'
            ? studio
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'bg-white text-zinc-900 shadow-sm'
            : studio
              ? 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
              : 'text-zinc-400 hover:bg-white/70 hover:text-zinc-700',
        )}
      >
        <ListIcon />
      </button>
      <button
        type="button"
        aria-label="Плитка"
        aria-pressed={value === 'grid'}
        title="Плитка"
        onClick={() => onChange('grid')}
        className={cn(
          'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
          value === 'grid'
            ? studio
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'bg-white text-zinc-900 shadow-sm'
            : studio
              ? 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
              : 'text-zinc-400 hover:bg-white/70 hover:text-zinc-700',
        )}
      >
        <GridIcon />
      </button>
    </div>
  );
}

export function WorkspaceToolbar<TFilter extends string, TSort extends string>({
  sectionTabs,
  filters,
  filter,
  onFilter,
  sorts,
  sort,
  onSort,
  view,
  onView,
  action,
}: {
  sectionTabs: ReactNode;
  filters?: ReadonlyArray<{ value: TFilter; label: string }>;
  filter?: TFilter;
  onFilter?: (value: TFilter) => void;
  sorts?: ReadonlyArray<{ value: TSort; label: string }>;
  sort?: TSort;
  onSort?: (value: TSort) => void;
  view?: WorkspaceView;
  onView?: (value: WorkspaceView) => void;
  action?: ReactNode;
}) {
  const studio = useStudioDesign();
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {filters && filter !== undefined && onFilter ? (
            <SegmentedControl
              value={filter}
              onChange={onFilter}
              options={filters}
              ariaLabel="Фильтр"
              role="tablist"
              tone="amber"
              size="sm"
              variant={studio ? 'studio' : 'default'}
              className={studio ? undefined : 'border-0 bg-zinc-100'}
            />
          ) : null}
          {sorts && sort !== undefined && onSort ? (
            <SegmentedControl
              value={sort}
              onChange={onSort}
              options={sorts}
              ariaLabel="Сортировка"
              role="tablist"
              tone="sky"
              size="sm"
              variant={studio ? 'studio' : 'default'}
              className={studio ? undefined : 'border-0 bg-zinc-100'}
            />
          ) : null}
          {view && onView ? <WorkspaceViewToggle value={view} onChange={onView} /> : null}
        </div>
      </div>
      {action ? (
        <div className={cn('flex flex-wrap items-center gap-2', studio ? 'mt-3' : 'mt-2')}>
          {action}
        </div>
      ) : null}
    </>
  );
}
