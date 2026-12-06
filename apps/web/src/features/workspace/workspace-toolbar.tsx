import { GridIcon, ListIcon } from '@/components/ui/icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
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
  const financial = useFinancialDesign();
  const buttonShape = studio ? 'rounded-full' : 'rounded-md';
  return (
    <div
      role="group"
      aria-label="Вид отображения"
      className={cn(
        'flex items-center gap-1 p-1',
        financial
          ? 'rounded-full bg-[#f6f4fb]'
          : studio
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
          'flex h-7 w-7 items-center justify-center transition-colors',
          buttonShape,
          value === 'list'
            ? financial
              ? 'bg-white text-[#6d4aff] shadow-sm'
              : studio
                ? 'bg-[#6c4cf1] text-white shadow-sm'
                : 'bg-white text-zinc-900 shadow-sm'
            : financial
              ? 'text-[#8a8a93] hover:bg-white/70 hover:text-[#2f3440]'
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
          'flex h-7 w-7 items-center justify-center transition-colors',
          buttonShape,
          value === 'grid'
            ? financial
              ? 'bg-white text-[#6d4aff] shadow-sm'
              : studio
                ? 'bg-[#6c4cf1] text-white shadow-sm'
                : 'bg-white text-zinc-900 shadow-sm'
            : financial
              ? 'text-[#8a8a93] hover:bg-white/70 hover:text-[#2f3440]'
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
  const financial = useFinancialDesign();
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!studio && filters && filter !== undefined && onFilter ? (
            <SegmentedControl
              value={filter}
              onChange={onFilter}
              options={filters}
              ariaLabel="Фильтр"
              role="tablist"
              tone="amber"
              size="sm"
              variant={financial ? 'financialPill' : 'default'}
              className={financial ? undefined : 'border-0 bg-zinc-100'}
            />
          ) : null}
          {!studio && sorts && sort !== undefined && onSort ? (
            <SegmentedControl
              value={sort}
              onChange={onSort}
              options={sorts}
              ariaLabel="Сортировка"
              role="tablist"
              tone="sky"
              size="sm"
              variant={financial ? 'financialPill' : 'default'}
              className={financial ? undefined : 'border-0 bg-zinc-100'}
            />
          ) : null}
          {studio && action ? (
            <div className="flex flex-wrap items-center gap-2 [&_.ui-button]:h-9">{action}</div>
          ) : null}
          {view && onView ? <WorkspaceViewToggle value={view} onChange={onView} /> : null}
        </div>
      </div>
      {!studio && action ? (
        <div className={cn('flex flex-wrap items-center gap-2', financial ? 'mt-3' : 'mt-2')}>
          {action}
        </div>
      ) : null}
    </>
  );
}
