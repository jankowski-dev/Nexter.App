import { SegmentedControl } from '@/components/ui/segmented-control';
import { Tabs } from '@/components/ui/tabs';
import { NavIcon } from '@/components/nav-icon';
import { fetchFiles, fetchNotes, fetchTasks, fetchVault } from '@/lib/api';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { FilesPage } from '../files/files-page';
import { NotesPage } from '../notes/notes-page';
import { TasksPage } from '../tasks/tasks-page';
import { VaultPage } from '../vault/vault-page';
import { SignalIcon, type SignalIconName } from './signal-icons';
import { workspaceTabIcons, workspaceTabs, type WorkspaceTab } from './workspace-tabs';

const signalTabPaths: Record<WorkspaceTab, string> = {
  tasks: '/workspace/tasks',
  notes: '/workspace/notes',
  secrets: '/workspace/secrets',
  files: '/workspace/files',
};

const signalTabIcons: Record<WorkspaceTab, SignalIconName> = {
  tasks: 'task',
  notes: 'notebook',
  secrets: 'shield',
  files: 'folder',
};

export function WorkspacePage({ tab }: { tab: WorkspaceTab }) {
  const navigate = useNavigate();
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const [search, setSearch] = useState('');

  const countsEnabled = signal;
  const tasksCount = useQuery({
    queryKey: ['ws-counts', 'tasks'],
    queryFn: () => fetchTasks({ limit: 500 }),
    enabled: countsEnabled,
    staleTime: 15_000,
  });
  const notesCount = useQuery({
    queryKey: ['ws-counts', 'notes'],
    queryFn: () => fetchNotes({ limit: 100 }),
    enabled: countsEnabled,
    staleTime: 15_000,
  });
  const filesCount = useQuery({
    queryKey: ['ws-counts', 'files'],
    queryFn: () => fetchFiles({ limit: 200 }),
    enabled: countsEnabled,
    staleTime: 15_000,
  });
  const vaultCount = useQuery({
    queryKey: ['vault'],
    queryFn: () => fetchVault(false),
    enabled: countsEnabled,
    staleTime: 15_000,
  });
  const counts: Record<WorkspaceTab, number | null> = {
    tasks: tasksCount.data ? tasksCount.data.data.filter((task) => !task.archivedAt).length : null,
    notes: notesCount.data ? notesCount.data.data.length : null,
    files: filesCount.data ? filesCount.data.data.length : null,
    secrets: vaultCount.data
      ? vaultCount.data.items.filter((item) => !item.archivedAt).length
      : null,
  };

  const changeTab = (next: WorkspaceTab) =>
    void navigate({
      to:
        next === 'tasks'
          ? '/workspace/tasks'
          : next === 'notes'
            ? '/workspace/notes'
            : next === 'secrets'
              ? '/workspace/secrets'
              : '/workspace/files',
    });

  const sectionTabs = signal ? (
    <nav className="fa-tabs ws-tabs" aria-label="Подразделы рабочего пространства" role="tablist">
      {workspaceTabs.map((item) => {
        const active = item.value === tab;
        return (
          <Link
            key={item.value}
            to={signalTabPaths[item.value]}
            role="tab"
            aria-selected={active}
            data-ws-tab={item.value}
            className={`fa-tab ws-tab ${active ? 'active' : ''}`}
          >
            <SignalIcon name={signalTabIcons[item.value]} size={14} className="ws-tab-ic" />
            <span>{item.label}</span>
            <span className="cnt" aria-hidden="true" data-ws-count={item.value}>
              {counts[item.value] ?? '…'}
            </span>
          </Link>
        );
      })}
    </nav>
  ) : ui2 ? (
    <Tabs
      value={tab}
      onChange={changeTab}
      options={workspaceTabs}
      ariaLabel="Разделы рабочего пространства"
    />
  ) : (
    <SegmentedControl
      value={tab}
      onChange={changeTab}
      options={workspaceTabs.map((item) => ({
        ...item,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <NavIcon name={workspaceTabIcons[item.value]} className="h-4 w-4" />
            {item.label}
          </span>
        ),
      }))}
      ariaLabel="Разделы рабочего пространства"
      role="tablist"
      variant={studio ? 'underline' : 'default'}
      className={studio ? undefined : 'border-0 bg-zinc-100'}
    />
  );

  if (signal) {
    return (
      <>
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
      </>
    );
  }

  return (
    <div className={cn('space-y-4', studio && 'studio-workspace')}>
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
