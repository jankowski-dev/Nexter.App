import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useStudioDesign } from '@/lib/design';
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
      variant={studio ? 'underline' : 'default'}
      className={studio ? undefined : 'border-0 bg-zinc-100'}
    />
  );

  return (
    <div className={cn('space-y-4', studio && 'studio-workspace')}>
      <PageHeader
        title="Рабочее пространство"
        actions={
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Введите запрос для поиска"
            aria-label="Поиск по рабочему пространству"
            className={cn(
              'w-full sm:w-[420px]',
              studio && 'h-11 rounded-full border-zinc-200/70 bg-white px-5 shadow-sm',
            )}
          />
        }
      />

      {tab === 'tasks' ? <TasksPage search={search} sectionTabs={sectionTabs} /> : null}
      {tab === 'notes' ? <NotesPage search={search} sectionTabs={sectionTabs} /> : null}
      {tab === 'secrets' ? <VaultPage search={search} sectionTabs={sectionTabs} /> : null}
      {tab === 'files' ? <FilesPage search={search} sectionTabs={sectionTabs} /> : null}
    </div>
  );
}
