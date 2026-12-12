import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BotSummary } from '@nexter/contracts';
import { BotCard } from './bot-card';

const bot = {
  id: 'bot-1',
  name: 'Grid bot',
  description: 'Secret description',
  icon: null,
  status: 'running',
  strategy: { key: 'grid_range', name: 'Сетка в диапазоне', icon: 'grid', kind: 'system' },
  budgetUsd: '1000',
  cashUsd: '400',
  maxPositions: 5,
  positionSizePct: 20,
  feeBps: 25,
  slippageBps: 10,
  maxDailyLossPct: 10,
  cooldownMinutes: 15,
  origin: 'manual',
  aiCandidateId: null,
  evaluationTimeframe: null,
  startedAt: '2026-12-12T10:00:00.000Z',
  stoppedAt: null,
  lastTickAt: '2026-12-12T12:00:00.000Z',
  archivedAt: null,
  createdAt: '2026-12-12T09:00:00.000Z',
  updatedAt: '2026-12-12T12:00:00.000Z',
  stats: {
    budgetUsd: '1000',
    cashUsd: '400',
    positionsValueUsd: '700',
    equityUsd: '1100',
    realizedPnlUsd: '100',
    unrealizedPnlUsd: '0',
    totalPnlUsd: '100',
    grossProfitUsd: '150',
    grossLossUsd: '50',
    profitFactor: '3.00',
    winRate: '75.00',
    tradesCount: 8,
    buysCount: 10,
    wins: 6,
    losses: 2,
    openPositions: 2,
    maxDrawdownPct: '0',
  },
  todayStats: { plUsd: '12.50', grossProfitUsd: '20', grossLossUsd: '7.5' },
} as BotSummary;

function render(value: BotSummary = bot) {
  return renderToStaticMarkup(
    <BotCard
      bot={value}
      busy={false}
      onOpen={() => undefined}
      onEdit={() => undefined}
      onDuplicate={() => undefined}
      onStart={() => undefined}
      onStop={() => undefined}
    />,
  );
}

describe('BotCard', () => {
  it('shows the compact all-time stats and today P&L without description or win rate', () => {
    const html = render();

    expect(html).toContain('PL за сегодня');
    expect(html).toContain('Прибыль / Убыток за сегодня');
    expect(html).toContain('PF');
    expect(html).toContain('Активные / закрытые');
    expect(html).toContain('Сетка в диапазоне');
    expect(html).not.toContain('Secret description');
    expect(html).not.toContain('Win rate');
    expect(html).toContain('aria-label="Настройки робота Grid bot"');
    expect(html).toContain('aria-label="Дублировать робота Grid bot"');
    expect(html).toContain('aria-label="Остановить робота Grid bot"');
  });

  it('colors the robot icon by today P&L and only uses soft color on the icon', () => {
    const positive = render();
    expect(positive).toContain('text-positive');
    expect(positive).toContain('border-positive');

    const negative = render({
      ...bot,
      todayStats: { plUsd: '-7.50', grossProfitUsd: '0', grossLossUsd: '7.5' },
    });
    expect(negative).toContain('text-negative');
    expect(negative).toContain('border-negative');
  });
});
