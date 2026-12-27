import { fetchFiles, fetchNotes, fetchTasks, fetchVault } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { FilesPage } from '../files/files-page';
import { NotesPage } from '../notes/notes-page';
import { TasksPage } from '../tasks/tasks-page';
import { VaultPage } from '../vault/vault-page';
import { SignalIcon, type SignalIconName } from './signal-icons';
import { workspaceTabs, type WorkspaceTab } from './workspace-tabs';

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
  const [search, setSearch] = useState('');

  const tasksCount = useQuery({
    queryKey: ['ws-counts', 'tasks'],
    queryFn: () => fetchTasks({ limit: 500 }),
    staleTime: 15_000,
  });
  const notesCount = useQuery({
    queryKey: ['ws-counts', 'notes'],
    queryFn: () => fetchNotes({ limit: 100 }),
    staleTime: 15_000,
  });
  const filesCount = useQuery({
    queryKey: ['ws-counts', 'files'],
    queryFn: () => fetchFiles({ limit: 200 }),
    staleTime: 15_000,
  });
  const vaultCount = useQuery({
    queryKey: ['vault'],
    queryFn: () => fetchVault(false),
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

  const sectionTabs = (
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
  );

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
