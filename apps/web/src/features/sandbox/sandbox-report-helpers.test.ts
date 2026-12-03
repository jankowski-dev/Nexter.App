import { describe, expect, it } from 'vitest';
import {
  formatSandboxPercentPlain,
  formatSandboxReportTimestamp,
  sandboxReportPrice,
} from './sandbox-report-helpers';

describe('sandbox report formatting', () => {
  it('formats numeric report timestamps and nulls', () => {
    expect(formatSandboxReportTimestamp(null)).toBe('—');
    expect(formatSandboxReportTimestamp(Date.UTC(2026, 0, 1))).toContain('2026');
  });

  it('keeps percent strings plain', () => {
    expect(formatSandboxPercentPlain('12.34')).toBe('12.34%');
  });

  it('formats position prices and nulls', () => {
    expect(sandboxReportPrice(null)).toBe('—');
    expect(sandboxReportPrice('1.23')).not.toBe('—');
  });
});
