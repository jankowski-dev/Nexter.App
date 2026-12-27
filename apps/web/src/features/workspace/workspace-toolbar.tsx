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

export function WorkspaceToolbar({
  sectionTabs,
  action,
}: {
  sectionTabs: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ws-tabs-row">
      {sectionTabs}
      <div className="ws-tabs-actions">{action}</div>
    </div>
  );
}
