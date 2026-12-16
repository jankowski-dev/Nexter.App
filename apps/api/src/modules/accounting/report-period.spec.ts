import { describe, expect, it } from 'vitest';
import {
  daysBetweenIso,
  isoDateInTimeZone,
  shiftIsoDate,
  shiftYearClamped,
  statisticsPresetBounds,
} from './report-period';

describe('statisticsPresetBounds', () => {
  // 22:30 UTC is already the next calendar day in Europe/Minsk (UTC+3).
  const now = new Date('2026-12-16T22:30:00.000Z');
  const timezone = 'Europe/Minsk';

  it('uses the owner timezone calendar day', () => {
    expect(isoDateInTimeZone(now, timezone)).toBe('2026-12-17');
    expect(isoDateInTimeZone(now, 'UTC')).toBe('2026-12-16');
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftIsoDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetweenIso('2026-12-11', '2026-12-17')).toBe(6);
  });

  it('builds day, week and month bounds with equal previous periods', () => {
    expect(statisticsPresetBounds('day', timezone, now)).toEqual({
      from: '2026-12-17',
      to: '2026-12-17',
      prev: { from: '2026-12-16', to: '2026-12-16' },
    });
    expect(statisticsPresetBounds('week', timezone, now)).toEqual({
      from: '2026-12-11',
      to: '2026-12-17',
      prev: { from: '2026-12-04', to: '2026-12-10' },
    });
    expect(statisticsPresetBounds('month', timezone, now)).toEqual({
      from: '2026-11-18',
      to: '2026-12-17',
      prev: { from: '2026-10-19', to: '2026-11-17' },
    });
  });

  it('builds ytd, year and all-time bounds', () => {
    expect(statisticsPresetBounds('ytd', timezone, now)).toEqual({
      from: '2026-01-01',
      to: '2026-12-17',
      prev: { from: '2025-01-01', to: '2025-12-17' },
    });
    expect(statisticsPresetBounds('year', timezone, now)).toEqual({
      from: '2025-12-18',
      to: '2026-12-17',
      prev: { from: '2024-12-18', to: '2025-12-17' },
    });
    expect(statisticsPresetBounds('all', timezone, now)).toEqual({
      from: null,
      to: '2026-12-17',
      prev: null,
    });
  });

  it('clamps the previous YTD period on leap day', () => {
    expect(shiftYearClamped('2028-02-29', -1)).toBe('2027-02-28');
    expect(statisticsPresetBounds('ytd', timezone, new Date('2028-02-29T10:00:00.000Z'))).toEqual({
      from: '2028-01-01',
      to: '2028-02-29',
      prev: { from: '2027-01-01', to: '2027-02-28' },
    });
  });
});
