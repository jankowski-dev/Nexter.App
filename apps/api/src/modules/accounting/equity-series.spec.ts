import { describe, expect, it } from 'vitest';
import type { EquityCurvePoint } from '@nexter/contracts';
import type { Database } from '@nexter/db';
import { shouldNotifyClosedGroups } from './ledger.service';
import {
  ReportingService,
  equitySeriesPlan,
  equitySeriesSince,
  groupMonthlyEquityPoints,
  hourlyEquityNote,
} from './reporting.service';

function point(date: string, equityUsd: string): EquityCurvePoint {
  return {
    date,
    cashUsd: '0',
    positionsValueUsd: equityUsd,
    equityUsd,
  };
}

describe('groupMonthlyEquityPoints', () => {
  it('keeps the last snapshot of each month in chronological order', () => {
    const points = groupMonthlyEquityPoints([
      point('2026-10-02T12:00:00.000Z', '100'),
      point('2026-10-28T12:00:00.000Z', '120'),
      point('2026-11-05T12:00:00.000Z', '130'),
      point('2026-11-20T12:00:00.000Z', '150'),
    ]);

    expect(points.map((item) => item.equityUsd)).toEqual(['120', '150']);
    expect(points[0]?.date).toBe('2026-10-28T12:00:00.000Z');
    expect(points[1]?.date).toBe('2026-11-20T12:00:00.000Z');
  });

  it('returns an empty array for no points', () => {
    expect(groupMonthlyEquityPoints([])).toEqual([]);
  });

  it('describes the first collected hour without claiming a rolling window start', () => {
    const note = hourlyEquityNote(new Date('2026-11-25T08:00:00.000Z'));
    expect(note).toContain('Почасовые точки собираются с 2026-11-25T08:00:00.000Z');
    expect(note).toContain('показаны последние 24 часа');
    expect(hourlyEquityNote(null)).toContain('ещё не собраны');
  });
});

describe('equity series week and quarter ranges', () => {
  it('plans daily snapshots for week/quarter and keeps day/month settings', () => {
    expect(equitySeriesPlan('week')).toEqual({
      lookbackDays: 7,
      granularity: 'day',
      note: 'Ежедневные снимки капитала за последние 7 дней.',
    });
    expect(equitySeriesPlan('quarter')).toEqual({
      lookbackDays: 90,
      granularity: 'day',
      note: 'Ежедневные снимки капитала за последние 90 дней.',
    });
    expect(equitySeriesPlan('day')).toMatchObject({ lookbackDays: 30, granularity: 'day' });
    expect(equitySeriesPlan('month')).toMatchObject({ lookbackDays: null, granularity: 'month' });

    const now = new Date('2026-12-25T12:00:00.000Z');
    expect(equitySeriesSince('week', now)).toBe('2026-12-18');
    expect(equitySeriesSince('day', now)).toBe('2026-11-25');
    expect(equitySeriesSince('quarter', now)).toBe('2026-09-26');
    expect(equitySeriesSince('month', now)).toBe('2025-12-25');
  });

  it('returns daily points for week and quarter without grouping by month', async () => {
    const snapshots = [
      {
        snapshotDate: '2026-10-01',
        capturedAt: new Date('2026-10-01T23:00:00.000Z'),
        cashUsd: '10.00',
        positionsValueUsd: '90.00',
        equityUsd: '100.00',
      },
      {
        snapshotDate: '2026-12-20',
        capturedAt: new Date('2026-12-20T23:00:00.000Z'),
        cashUsd: '20.00',
        positionsValueUsd: '80.00',
        equityUsd: '100.00',
      },
    ];
    const db = {
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: async () => snapshots,
          }),
        }),
      }),
    } as unknown as Database;
    const service = new ReportingService(db, {} as never, {} as never, {} as never);

    const week = await service.equitySeries('user-1', 'week');
    expect(week).toMatchObject({
      range: 'week',
      granularity: 'day',
      valuation: 'daily-snapshots',
      note: 'Ежедневные снимки капитала за последние 7 дней.',
    });
    expect(week.points).toHaveLength(2);
    expect(week.points[0]).toEqual({
      date: '2026-10-01T23:00:00.000Z',
      cashUsd: '10.00',
      positionsValueUsd: '90.00',
      equityUsd: '100.00',
    });

    const quarter = await service.equitySeries('user-1', 'quarter');
    expect(quarter).toMatchObject({
      range: 'quarter',
      granularity: 'day',
      valuation: 'daily-snapshots',
      note: 'Ежедневные снимки капитала за последние 90 дней.',
    });
    expect(quarter.points.map((point) => point.date)).toEqual([
      '2026-10-01T23:00:00.000Z',
      '2026-12-20T23:00:00.000Z',
    ]);
  });
});

describe('shouldNotifyClosedGroups', () => {
  it('skips notifications for an idempotent replay and for empty groups', () => {
    expect(shouldNotifyClosedGroups(false, ['group-1'])).toBe(true);
    expect(shouldNotifyClosedGroups(true, ['group-1'])).toBe(false);
    expect(shouldNotifyClosedGroups(false, [])).toBe(false);
  });
});
