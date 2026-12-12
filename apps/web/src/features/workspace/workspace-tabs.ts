export type WorkspaceTab = 'tasks' | 'notes' | 'secrets' | 'files';

export const workspaceTabs: ReadonlyArray<{ value: WorkspaceTab; label: string }> = [
  { value: 'tasks', label: 'Задачи' },
  { value: 'notes', label: 'Заметки' },
  { value: 'secrets', label: 'Секреты' },
  { value: 'files', label: 'Файлы' },
];

export const workspaceTabIcons: Record<WorkspaceTab, 'tasks' | 'notes' | 'vault' | 'upload'> = {
  tasks: 'tasks',
  notes: 'notes',
  secrets: 'vault',
  files: 'upload',
};
