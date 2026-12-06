export type WorkspaceTab = 'tasks' | 'notes' | 'secrets' | 'files';

export const workspaceTabs: ReadonlyArray<{ value: WorkspaceTab; label: string }> = [
  { value: 'tasks', label: 'Tasks' },
  { value: 'notes', label: 'Notes' },
  { value: 'secrets', label: 'Secrets' },
  { value: 'files', label: 'Files' },
];
