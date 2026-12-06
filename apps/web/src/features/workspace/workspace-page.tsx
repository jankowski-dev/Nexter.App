import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SearchIcon } from '@/components/ui/icons';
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

function workspaceGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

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

  const searchInput = financial ? (
    <div className="relative w-full lg:w-[440px]">
      <SearchIcon className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#8a8a93]" />
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Введите запрос для поиска"
        aria-label="Поиск по рабочему пространству"
        className="h-12 rounded-full border-transparent bg-white pl-12 pr-5 text-[15px] shadow-[0_18px_40px_-32px_rgba(47,52,64,0.35)] placeholder:text-[#a7a3b3] focus:border-[#d8d2ff] focus:ring-4 focus:ring-[#6d4aff]/10"
      />
    </div>
  ) : (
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
  );

  return (
    <div
      className={cn('space-y-4', studio && 'studio-workspace', financial && 'financial-workspace')}
    >
      {financial ? (
        <div className="financial-hero flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="financial-eyebrow">Рабочее пространство</p>
            <h1 className="financial-greeting">{workspaceGreeting()}</h1>
            <p className="financial-subtitle">Задачи, заметки и доступы в одном месте.</p>
          </div>
          {searchInput}
        </div>
      ) : (
        <PageHeader title="Рабочее пространство" actions={searchInput} />
      )}

      {tab === 'tasks' ? <TasksPage search={search} sectionTabs={sectionTabs} /> : null}
      {tab === 'notes' ? <NotesPage search={search} sectionTabs={sectionTabs} /> : null}
      {tab === 'secrets' ? <VaultPage search={search} sectionTabs={sectionTabs} /> : null}
      {tab === 'files' ? <FilesPage search={search} sectionTabs={sectionTabs} /> : null}
    </div>
  );
}
