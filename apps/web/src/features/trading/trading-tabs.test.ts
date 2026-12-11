import { describe, expect, it } from 'vitest';
import { tradingTabs } from './trading-tabs';

describe('tradingTabs', () => {
  it('contains overview, tokens, orders, operations, robots and sandbox', () => {
    expect(tradingTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'tokens',
      'orders',
      'operations',
      'robots',
      'sandbox',
    ]);
    expect(tradingTabs.map((tab) => tab.label)).toEqual([
      'Обзор',
      'Токены',
      'Ордера',
      'Операции',
      'Роботы',
      'Песочница',
    ]);
  });
});
