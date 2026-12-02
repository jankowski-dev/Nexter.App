import type { BotAggregateStats } from '@nexter/contracts';
import { formatPct, formatRatio, formatSignedUsd, formatUsd } from '@/lib/format';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BotStatsCards } from './bot-stats-cards';

const stats: BotAggregateStats = {
  period: 'today',
  from: '2026-12-02T00:00:00.000Z',
  to: '2026-12-02T12:00:00.000Z',
  plUsd: '125.50',
  grossProfitUsd: '200.00',
  grossLossUsd: '74.50',
  averageProfitFactor: '2.68',
  budgetUsd: '1500.00',
  plPct: '8.37',
  botsCount: 2,
  closedTradesCount: 4,
};

function render(overrides: Partial<BotAggregateStats> = {}, loading = false) {
  return renderToStaticMarkup(
    <BotStatsCards
      stats={{ ...stats, ...overrides }}
      period="today"
      onPeriodChange={() => undefined}
      loading={loading}
      onRetry={() => undefined}
    />,
  );
}

describe('BotStatsCards', () => {
  it('renders the six aggregate metrics with unified formatting', () => {
    const html = render();

    expect(html).toContain('Статистика роботов');
    for (const title of ['PL', 'Прибыль', 'Убыток', 'PF (средний)', 'Бюджет', 'PL %']) {
      expect(html).toContain(title);
    }
    expect(html).toContain(formatSignedUsd(stats.plUsd));
    expect(html).toContain(formatUsd(stats.grossProfitUsd));
    expect(html).toContain(formatUsd(stats.grossLossUsd));
    expect(html).toContain(formatRatio(stats.averageProfitFactor));
    expect(html).toContain(formatUsd(stats.budgetUsd));
    expect(html).toContain(formatPct(stats.plPct));
    expect(html).toContain('Сегодня');
    expect(html).toContain('7 дней');
    expect(html).toContain('Месяц');
    expect(html).toContain('aria-pressed="true"');
  });

  it('renders dashes for null PF and PL %', () => {
    const html = render({ averageProfitFactor: null, plPct: null });

    expect(html.match(/—/g)).toHaveLength(2);
  });

  it('renders a loading skeleton', () => {
    const html = render({}, true);

    expect(html).toContain('aria-label="Загрузка статистики роботов"');
  });

  it('renders an error with a retry action', () => {
    const html = renderToStaticMarkup(
      <BotStatsCards
        period="today"
        onPeriodChange={() => undefined}
        error="Не удалось загрузить статистику роботов"
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('Не удалось загрузить статистику роботов');
    expect(html).toContain('Повторить');
  });
});
