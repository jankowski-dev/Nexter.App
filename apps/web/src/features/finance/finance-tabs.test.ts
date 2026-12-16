import { describe, expect, it } from 'vitest';
import { financeTabs } from './finance-tabs';

describe('financeTabs', () => {
  it('contains the four finance tabs in order', () => {
    expect(financeTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'journal',
      'accounts',
      'statistics',
    ]);
    expect(financeTabs.map((tab) => tab.label)).toEqual(['Обзор', 'Журнал', 'Счета', 'Статистика']);
  });
});
