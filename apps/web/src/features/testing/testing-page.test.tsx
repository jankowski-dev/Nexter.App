import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BotAggregateStats, BotStrategyTemplate, BotSummary } from '@nexter/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../settings/use-settings', () => ({
  useRuntimeSettings: () => ({
    botDefaultBudgetUsd: '1000.00',
    botDefaultMaxPositions: 5,
    botDefaultPositionSizePct: 20,
    botDefaultFeeBps: 25,
    botDefaultSlippageBps: 10,
    botDefaultDailyLossPct: 10,
    botDefaultCooldownMinutes: 15,
  }),
  useTokenSettings: () => ({ data: { robotGroupId: 'group-1' } }),
}));

vi.mock('@/lib/confirm', () => ({
  useConfirm: () => vi.fn(async () => true),
}));

vi.mock('@/components/ui/drawer', async () => {
  const React = await import('react');
  return {
    Drawer: (props: Record<string, unknown>) =>
      React.createElement(
        'div',
        {
          'data-mock-drawer': 'true',
          'data-open': String(props.open),
          'data-title': props.title,
          'data-description': props.description,
          'data-size': props.size,
        },
        props.titleIcon as React.ReactNode,
        props.children as React.ReactNode,
        props.footer as React.ReactNode,
      ),
  };
});

import { TestingPage } from './testing-page';

const template: BotStrategyTemplate = {
  key: 'momentum_breakout',
  name: 'Momentum Breakout',
  description: 'Пробой импульса',
  guide: 'Как работает стратегия',
  bestFor: 'Трендовый рынок',
  risks: 'Риск ложного пробоя',
  icon: 'rocket',
  kind: 'system',
  defaultParams: { lookback: 20 },
  paramFields: [{ key: 'lookback', label: 'Окно', type: 'number', integer: true }],
};

function makeBot(overrides: Partial<BotSummary> = {}): BotSummary {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    name: 'Momentum BSC',
    description: 'Тестовый робот',
    icon: null,
    status: 'running',
    strategy: {
      key: 'momentum_breakout',
      name: 'Momentum Breakout',
      icon: 'rocket',
      kind: 'system',
    },
    budgetUsd: '1000.00',
    cashUsd: '900.00',
    maxPositions: 5,
    positionSizePct: 20,
    feeBps: 25,
    slippageBps: 10,
    maxDailyLossPct: 10,
    cooldownMinutes: 15,
    origin: 'manual',
    aiCandidateId: null,
    evaluationTimeframe: null,
    startedAt: '2026-12-26T10:00:00.000Z',
    stoppedAt: null,
    lastTickAt: '2026-12-26T11:00:00.000Z',
    archivedAt: null,
    createdAt: '2026-12-26T09:00:00.000Z',
    updatedAt: '2026-12-26T11:00:00.000Z',
    stats: {
      budgetUsd: '1000.00',
      cashUsd: '900.00',
      positionsValueUsd: '120.00',
      equityUsd: '1020.00',
      realizedPnlUsd: '20.00',
      unrealizedPnlUsd: '0.00',
      totalPnlUsd: '20.00',
      grossProfitUsd: '30.00',
      grossLossUsd: '10.00',
      profitFactor: '3.00',
      winRate: '66.67',
      tradesCount: 3,
      buysCount: 2,
      wins: 2,
      losses: 1,
      openPositions: 1,
      maxDrawdownPct: '1.50',
    },
    periodStats: null,
    ...overrides,
  };
}

const aggregateStats: BotAggregateStats = {
  period: 'today',
  from: '2026-12-26T00:00:00.000Z',
  to: '2026-12-26T12:00:00.000Z',
  plUsd: '20.00',
  grossProfitUsd: '30.00',
  grossLossUsd: '10.00',
  profitFactor: '3.00',
  budgetUsd: '1000.00',
  plPct: '2.00',
  botsCount: 1,
  activeBotsCount: 1,
  closedTradesCount: 3,
};

function renderPage(bots: BotSummary[] = [makeBot()]): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(['trading-bot-strategies'], { data: [template] });
  queryClient.setQueryData(['trading-bots', 'today'], { data: bots });
  queryClient.setQueryData(['trading-bots-stats', 'today'], aggregateStats);

  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <TestingPage />
    </QueryClientProvider>,
  );
}

describe('TestingPage markup', () => {
  it('renders the robot stats, sort tabs, running bot card and create form drawer', () => {
    const html = renderPage();

    expect(html).toContain('Статистика роботов');
    expect(html).toContain('aria-label="Сортировка роботов"');
    for (const label of ['По P&amp;L', 'По капиталу', 'По профит-фактору']) {
      expect(html).toContain(label);
    }
    expect(html).toContain('Добавить робота');
    expect(html).toContain('Momentum BSC');
    expect(html).toContain('Работает');
    expect(html).toContain('Тестовый робот');
    expect(html).toContain('Momentum Breakout');
    expect(html).toContain('Настройки');
    expect(html).toContain('Дублировать');
    expect(html).toContain('Остановить');
    for (const label of [
      'Капитал',
      'P&amp;L всего',
      'PF всего',
      'Прибыль всего',
      'Убыток всего',
      'Win rate',
      'Сделки всего',
      'Позиции',
    ]) {
      expect(html).toContain(label);
    }

    expect(html).toContain('data-title="Новый робот"');
    expect(html).toContain('data-description="Бумажный портфель. Реальные свопы не выполняются."');
    expect(html).toContain('data-size="lg"');
    expect(html).toContain('data-open="false"');
    for (const label of [
      'Название',
      'Пресет из песочницы',
      'Без пресета',
      'Стратегия',
      'Описание',
      'Иконка робота',
      'Загрузить иконку',
      'Параметры стратегии · Momentum Breakout',
      'Что это за стратегия?',
      'Токены из группы «Избранное»',
      'Выбрано: 0',
      'Загрузка токенов…',
      'Бюджет, USD',
      'Макс. позиций',
      'Размер позиции, %',
      'Пауза после сделки, мин',
      'Комиссия, bps',
      'Проскальзывание, bps',
      'Дневной лимит убытка, %',
      'Отмена',
      'Создать',
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('placeholder="Momentum BSC"');
    expect(html).toContain('placeholder="Что тестируем и на каком рынке"');
    expect(html).toContain('aria-label="Поиск токена"');
    expect(html).toContain('aria-label="Файл иконки робота"');
  });

  it('renders the empty robots state', () => {
    const html = renderPage([]);

    expect(html).toContain('Роботов пока нет');
    expect(html).toContain('Добавьте робота, выберите встроенную стратегию, токены и бюджет.');
    expect(html.match(/Добавить робота/g)).toHaveLength(2);
  });

  it('renders a stopped bot with start action and a null profit factor dash', () => {
    const bot = makeBot({
      status: 'stopped',
      startedAt: null,
      lastTickAt: null,
      stats: {
        ...makeBot().stats,
        totalPnlUsd: '0.00',
        profitFactor: null,
      },
    });
    const html = renderPage([bot]);

    expect(html).toContain('Остановлен');
    expect(html).toContain('Запустить');
    expect(html).toContain('PF всего');
    expect(html).toContain('>—<');
  });
});
