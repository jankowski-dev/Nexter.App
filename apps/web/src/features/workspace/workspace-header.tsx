import { SortIcon } from '@/components/ui/icons';
import type { ReactNode } from 'react';
import { WorkspaceMenu } from './workspace-menu';
import { WorkspaceViewToggle, type WorkspaceView } from './workspace-toolbar';
import { SignalIcon } from './signal-icons';

export function WorkspaceHeader<TSort extends string>({
  title,
  search,
  onSearch,
  sorts,
  sort,
  onSort,
  view,
  onView,
  filter,
  controls,
}: {
  title: string;
  search: string;
  onSearch: (value: string) => void;
  sorts?: ReadonlyArray<{ value: TSort; label: string }>;
  sort?: TSort;
  onSort?: (value: TSort) => void;
  view?: WorkspaceView;
  onView?: (value: WorkspaceView) => void;
  filter?: ReactNode;
  controls?: ReactNode;
}) {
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

  return (
    <div className="view-head ws-head">
      <div className="ws-title-block">
        <h1 className="display-title">{title}</h1>
      </div>
      <div className="ws-head-actions">
        {controls ?? (
          <>
            {filter}
            {sortMenu}
            {view && onView ? <WorkspaceViewToggle value={view} onChange={onView} /> : null}
          </>
        )}
        <label className="ws-search">
          <SignalIcon name="search" size={15} />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Введите запрос для поиска"
            aria-label={`Поиск в разделе «${title}»`}
            autoComplete="off"
          />
        </label>
      </div>
    </div>
  );
}
