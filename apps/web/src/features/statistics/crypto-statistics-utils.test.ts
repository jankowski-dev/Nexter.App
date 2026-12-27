import { describe, expect, it } from 'vitest';
import { formatPeriodRange } from './crypto-statistics-utils';

describe('crypto statistics utils', () => {
  it('formats period ranges in human-readable Russian', () => {
    expect(formatPeriodRange({ from: null, to: null, timezone: 'Europe/Minsk' })).toBe(
      'За всё время',
    );
    expect(
      formatPeriodRange({ from: '2026-12-16', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('16 декабря 2026');
    expect(
      formatPeriodRange({ from: '2026-12-10', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('10 — 16 декабря 2026');
    expect(
      formatPeriodRange({ from: '2026-11-17', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('17 ноября — 16 декабря 2026');
    expect(
      formatPeriodRange({ from: '2025-12-17', to: '2026-12-16', timezone: 'Europe/Minsk' }),
    ).toBe('17 декабря 2025 — 16 декабря 2026');
  });
});
