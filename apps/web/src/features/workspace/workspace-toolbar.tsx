import { GridIcon, ListIcon } from '@/components/ui/icons';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import { SignalIcon } from './signal-icons';

export type WorkspaceView = 'list' | 'grid';

export function WorkspaceViewToggle({
  value,
  onChange,
}: {
  value: WorkspaceView;
  onChange: (value: WorkspaceView) => void;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  if (signal) {
    return (
      <div role="group" aria-label="Вид отображения" className="ws-seg">
        <button
          type="button"
          aria-label="Список"
          aria-pressed={value === 'list'}
          title="Список"
          onClick={() => onChange('list')}
          className={cn('ws-seg-btn', value === 'list' && 'active')}
        >
          <SignalIcon name="list" size={15} />
        </button>
        <button
          type="button"
          aria-label="Плитка"
          aria-pressed={value === 'grid'}
          title="Плитка"
          onClick={() => onChange('grid')}
          className={cn('ws-seg-btn', value === 'grid' && 'active')}
        >
          <SignalIcon name="grid" size={15} />
        </button>
      </div>
    );
  }
  const buttonShape = studio ? 'rounded-full' : 'rounded-md';
  const activeClass = studio
    ? 'bg-[#6c4cf1] text-white shadow-sm'
    : 'bg-white text-zinc-900 shadow-sm';
  const inactiveClass = studio
    ? 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
    : 'text-zinc-400 hover:bg-white/70 hover:text-zinc-700';

  return (
    <div
      role="group"
      aria-label="Вид отображения"
      className={cn(
        'ui2-view-toggle flex items-center gap-1 p-1',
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
          'ui2-view-toggle-option flex h-7 w-7 items-center justify-center transition-colors',
          buttonShape,
          value === 'list' ? activeClass : inactiveClass,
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
          'ui2-view-toggle-option flex h-7 w-7 items-center justify-center transition-colors',
          buttonShape,
          value === 'grid' ? activeClass : inactiveClass,
        )}
      >
        <GridIcon />
      </button>
    </div>
  );
}

export function WorkspaceToolbar({
  sectionTabs,
  view,
  onView,
  action,
}: {
  sectionTabs: ReactNode;
  view?: WorkspaceView;
  onView?: (value: WorkspaceView) => void;
  action?: ReactNode;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  if (signal) {
    return (
      <div className="ws-tabs-row">
        {sectionTabs}
        <div className="ws-tabs-actions">{action}</div>
      </div>
    );
  }
  if (ui2) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">{sectionTabs}</div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {view && onView ? <WorkspaceViewToggle value={view} onChange={onView} /> : null}
          {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {studio && action ? (
            <div className="flex flex-wrap items-center gap-2 [&_.ui-button]:h-9">{action}</div>
          ) : null}
          {!studio && view && onView ? (
            <WorkspaceViewToggle value={view} onChange={onView} />
          ) : null}
        </div>
      </div>
      {!studio && action ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">{action}</div>
      ) : null}
    </>
  );
}
