import { describe, expect, it } from 'vitest';
import { canWriteOffDust, dustRemainingValue } from './dust-writeoff';

describe('dust write-off', () => {
  it('values the remainder at the live price when available', () => {
    expect(dustRemainingValue('0.61161042', '0.00102', '0.00055')?.toFixed(8)).toBe('0.00062384');
  });

  it('falls back to the remaining cost basis without a quote', () => {
    expect(dustRemainingValue('0.61161042', null, '0.00055')?.toFixed(8)).toBe('0.00055000');
  });

  it('only offers write-off for sub-cent dust', () => {
    expect(canWriteOffDust('0.61161042', '0.00102', '0.00055')).toBe(true);
    expect(canWriteOffDust('10', '1', '10')).toBe(false);
    expect(canWriteOffDust('0', '1', '0')).toBe(false);
    expect(canWriteOffDust('not-a-number', '1', '0')).toBe(false);
  });
});
