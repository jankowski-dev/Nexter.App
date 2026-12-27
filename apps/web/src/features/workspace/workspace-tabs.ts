export type WorkspaceTab = 'tasks' | 'notes' | 'secrets' | 'files';

export const workspaceTabs: ReadonlyArray<{ value: WorkspaceTab; label: string }> = [
  { value: 'tasks', label: 'Задачи' },
  { value: 'notes', label: 'Заметки' },
  { value: 'secrets', label: 'Секреты' },
  { value: 'files', label: 'Файлы' },
];
