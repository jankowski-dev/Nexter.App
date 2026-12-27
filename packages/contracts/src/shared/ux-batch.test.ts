import { describe, expect, it } from 'vitest';
import {
  equitySeriesQuerySchema,
  equitySeriesSchema,
  financeSummarySchema,
  settingsInputDefaults,
  viberAckRequestSchema,
  viberFrequencySchema,
  viberNotificationSchema,
} from '../index';

describe('ux batch contracts', () => {
  it('defaults trade and viber settings', () => {
    expect(settingsInputDefaults.notifyTradesClosed).toBe(true);
    expect(settingsInputDefaults.viberNotificationsEnabled).toBe(true);
    expect(settingsInputDefaults.viberFrequency).toBe('instant');
    expect(settingsInputDefaults.viberDigestTime).toBe('20:00');
  });

  it('accepts only supported viber frequencies and ack states', () => {
    expect(viberFrequencySchema.parse('hourly')).toBe('hourly');
    expect(viberFrequencySchema.safeParse('weekly').success).toBe(false);
    expect(viberAckRequestSchema.parse({ status: 'sent' })).toEqual({ status: 'sent' });
    expect(viberAckRequestSchema.safeParse({ status: 'pending' }).success).toBe(false);
  });

  it('validates a viber notification and equity range', () => {
    expect(
      viberNotificationSchema.parse({
        id: '00000000-0000-4000-8000-000000000001',
        type: 'trade_closed',
        title: 'Сделка закрыта: CAKE',
        body: 'P&L: +$12.34',
        payload: { groupId: 'g1' },
        status: 'pending',
        attempts: 0,
        error: null,
        sentAt: null,
        createdAt: '2026-11-25T10:00:00.000Z',
      }).status,
    ).toBe('pending');
    expect(equitySeriesQuerySchema.parse({})).toEqual({ range: 'day' });
    expect(equitySeriesQuerySchema.parse({ range: 'week' })).toEqual({ range: 'week' });
    expect(equitySeriesQuerySchema.parse({ range: 'quarter' })).toEqual({ range: 'quarter' });
    expect(equitySeriesQuerySchema.safeParse({ range: 'year' }).success).toBe(false);

    const series = equitySeriesSchema.parse({
      range: 'week',
      granularity: 'day',
      valuation: 'daily-snapshots',
      note: 'Ежедневные снимки капитала за последние 7 дней.',
      points: [],
    });
    expect(series.range).toBe('week');
    expect(series.granularity).toBe('day');
    expect(
      equitySeriesSchema.safeParse({ ...series, range: 'quarter', granularity: 'quarter' }).success,
    ).toBe(false);
    expect(equitySeriesSchema.safeParse({ ...series, granularity: 'week' }).success).toBe(false);
  });

  it('requires todayExpenseBase on the finance summary contract', () => {
    const summary = {
      baseCurrency: 'BYN',
      month: '2026-12',
      incomeBase: '0.00',
      expenseBase: '0.00',
      netBase: '0.00',
      todayExpenseBase: '12.50',
      assetsBase: '0.00',
      liabilitiesBase: '0.00',
      netWorthBase: '0.00',
      accounts: [],
      categories: [],
      months: [],
    };
    expect(financeSummarySchema.parse(summary).todayExpenseBase).toBe('12.50');
    const { todayExpenseBase: _omitted, ...withoutToday } = summary;
    expect(financeSummarySchema.safeParse(withoutToday).success).toBe(false);
  });
});
