import { describe, expect, it } from 'vitest';
import { workspaceTabs } from './workspace-tabs';

describe('workspaceTabs', () => {
  it('contains Russian workspace tabs', () => {
    expect(workspaceTabs.map((tab) => tab.value)).toEqual(['tasks', 'notes', 'secrets', 'files']);
    expect(workspaceTabs.map((tab) => tab.label)).toEqual([
      'Задачи',
      'Заметки',
      'Секреты',
      'Файлы',
    ]);
  });
});
