import { describe, expect, it } from 'vitest';
import { Decimal } from '../../shared/money/decimal';
import { isDustDelta } from './reconciliation.math';

describe('reconciliation dust tolerance', () => {
  it('ignores a sub-cent on-chain remainder', () => {
    expect(isDustDelta(new Decimal('0.61161042'), '0.00102')).toBe(true);
  });

  it('does not ignore a material difference', () => {
    expect(isDustDelta(new Decimal('10'), '1')).toBe(false);
  });

  it('requires a positive price', () => {
    expect(isDustDelta(new Decimal('0.61161042'), null)).toBe(false);
    expect(isDustDelta(new Decimal('0.61161042'), '0')).toBe(false);
    expect(isDustDelta(new Decimal('0.61161042'), 'nope')).toBe(false);
  });
});
