import { describe, expect, it } from 'vitest';
import { tradingTabs } from './trading-tabs';

describe('tradingTabs', () => {
  it('contains the five operational tabs and no Orders or Statistics tab', () => {
    expect(tradingTabs.map((tab) => tab.value)).toEqual([
      'overview',
      'tokens',
      'operations',
      'robots',
      'sandbox',
    ]);
    expect(tradingTabs.map((tab) => tab.label)).toEqual([
      'Обзор',
      'Токены',
      'Операции',
      'Роботы',
      'Песочница',
    ]);
  });
});
