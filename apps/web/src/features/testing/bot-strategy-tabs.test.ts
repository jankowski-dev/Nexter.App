import { describe, expect, it } from 'vitest';
import type { BotSummary } from '@nexter/contracts';
import { botStrategyTabs } from './bot-strategy-tabs';

function bot(id: string, key: string, name: string) {
  return { id, strategy: { key, name } } as BotSummary;
}

describe('botStrategyTabs', () => {
  it('adds one tab per strategy with a robot count', () => {
    const tabs = botStrategyTabs([
      bot('1', 'grid_range', 'Сетка'),
      bot('2', 'grid_range', 'Сетка'),
      bot('3', 'momentum_breakout', 'Импульс'),
    ]);
    expect(tabs).toEqual([
      { key: null, label: 'Все', count: 3 },
      { key: 'grid_range', label: 'Сетка', count: 2 },
      { key: 'momentum_breakout', label: 'Импульс', count: 1 },
    ]);
  });
});
