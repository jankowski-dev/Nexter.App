import { describe, expect, it } from 'vitest';
import { Decimal } from '../../shared/money/decimal';
import { DUST_WRITE_OFF_MAX_RATIO, dustStatus } from './dust-policy';

const d = (value: string) => new Decimal(value);

describe('dustStatus', () => {
  it('treats a tiny remainder below both cost and market limits as dust', () => {
    expect(
      dustStatus({
        remainingAmount: d('0.001'),
        totalAmount: d('10'),
        remainingCostUsd: d('0.01'),
        marketValueUsd: d('0.05'),
      }),
    ).toMatchObject({ isDust: true });
    expect(DUST_WRITE_OFF_MAX_RATIO.toFixed(3)).toBe('0.001');
  });

  it('rejects dust when market value exceeds the dollar limit even if cost is tiny', () => {
    expect(
      dustStatus({
        remainingAmount: d('0.001'),
        totalAmount: d('10'),
        remainingCostUsd: d('0.01'),
        marketValueUsd: d('0.20'),
      }).isDust,
    ).toBe(false);
  });

  it('rejects dust when remaining cost basis exceeds the dollar limit', () => {
    expect(
      dustStatus({
        remainingAmount: d('0.001'),
        totalAmount: d('10'),
        remainingCostUsd: d('0.20'),
        marketValueUsd: d('0.05'),
      }).isDust,
    ).toBe(false);
  });

  it('rejects remainders above the original lot ratio or empty positions', () => {
    expect(
      dustStatus({
        remainingAmount: d('1'),
        totalAmount: d('10'),
        remainingCostUsd: d('0.01'),
        marketValueUsd: d('0.01'),
      }).isDust,
    ).toBe(false);
    expect(
      dustStatus({
        remainingAmount: d('0'),
        totalAmount: d('10'),
        remainingCostUsd: d('0'),
        marketValueUsd: d('0'),
      }).isDust,
    ).toBe(false);
  });
});
