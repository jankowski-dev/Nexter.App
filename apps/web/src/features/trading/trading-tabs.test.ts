import { describe, expect, it } from 'vitest';
import { tradingTabs } from './trading-tabs';

describe('tradingTabs', () => {
  it('contains overview, tokens, orders, journal, statistics, robots and sandbox', () => {
    expect(tradingTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'tokens',
      'orders',
      'journal',
      'statistics',
      'robots',
      'sandbox',
    ]);
    expect(tradingTabs.map((tab) => tab.label)).toEqual([
      'Обзор',
      'Токены',
      'Ордера',
      'Журнал',
      'Статистика',
      'Роботы',
      'Песочница',
    ]);
  });
});
