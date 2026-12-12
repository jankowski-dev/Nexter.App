import { describe, expect, it } from 'vitest';
import { formatUptime } from './bot-uptime';

const start = new Date('2026-01-01T00:00:00.000Z');

describe('formatUptime', () => {
  it('uses compact day/hour/minute units', () => {
    expect(formatUptime(start.toISOString(), start.getTime() + 7_000)).toBe('7s');
    expect(formatUptime(start.toISOString(), start.getTime() + 5 * 60_000 + 7_000)).toBe('5m 7s');
    expect(formatUptime(start.toISOString(), start.getTime() + 3_600_000 + 11 * 60_000)).toBe(
      '1h 11m',
    );
    expect(
      formatUptime(start.toISOString(), start.getTime() + 2 * 86_400_000 + 3_600_000 + 11 * 60_000),
    ).toBe('2d 1h 11m');
  });

  it('handles a missing start', () => {
    expect(formatUptime(null, Date.now())).toBe('—');
  });
});
