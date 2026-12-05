import { describe, expect, it } from 'vitest';
import { financeTabs } from './finance-tabs';

describe('financeTabs', () => {
  it('contains the five finance tabs in order', () => {
    expect(financeTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'operations',
      'accounts',
      'categories',
      'statistics',
    ]);
    expect(financeTabs.map((tab) => tab.label)).toEqual([
      'Обзор',
      'Операции',
      'Счета',
      'Категории',
      'Статистика',
    ]);
  });
});
