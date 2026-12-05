export type WorkspaceTab = 'tasks' | 'notes';

export const workspaceTabs: ReadonlyArray<{ value: WorkspaceTab; label: string }> = [
  { value: 'tasks', label: 'Задачи' },
  { value: 'notes', label: 'Заметки' },
];
