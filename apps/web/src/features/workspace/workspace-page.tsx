import { SegmentedControl } from '@/components/ui/segmented-control';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { FilesPage } from '../files/files-page';
import { NotesPage } from '../notes/notes-page';
import { TasksPage } from '../tasks/tasks-page';
import { VaultPage } from '../vault/vault-page';
import { workspaceTabs, type WorkspaceTab } from './workspace-tabs';

export function WorkspacePage({ tab }: { tab: WorkspaceTab }) {
  const navigate = useNavigate();
  const studio = useStudioDesign();
  const financial = useFinancialDesign();
  const [search, setSearch] = useState('');

  const sectionTabs = (
    <SegmentedControl
      value={tab}
      onChange={(next) =>
        void navigate({
          to:
            next === 'tasks'
              ? '/workspace/tasks'
              : next === 'notes'
                ? '/workspace/notes'
                : next === 'secrets'
                  ? '/workspace/secrets'
                  : '/workspace/files',
        })
      }
      options={workspaceTabs}
      ariaLabel="Разделы рабочего пространства"
      role="tablist"
      variant={financial ? 'financial' : studio ? 'underline' : 'default'}
      className={studio || financial ? undefined : 'border-0 bg-zinc-100'}
    />
  );

  return (
    <div
      className={cn('space-y-4', studio && 'studio-workspace', financial && 'financial-workspace')}
    >
      {tab === 'tasks' ? (
        <TasksPage search={search} onSearch={setSearch} sectionTabs={sectionTabs} />
      ) : null}
      {tab === 'notes' ? (
        <NotesPage search={search} onSearch={setSearch} sectionTabs={sectionTabs} />
      ) : null}
      {tab === 'secrets' ? (
        <VaultPage search={search} onSearch={setSearch} sectionTabs={sectionTabs} />
      ) : null}
      {tab === 'files' ? (
        <FilesPage search={search} onSearch={setSearch} sectionTabs={sectionTabs} />
      ) : null}
    </div>
  );
}
