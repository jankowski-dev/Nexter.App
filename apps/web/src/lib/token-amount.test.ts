import { describe, expect, it } from 'vitest';
import {
  formatTokenAmountForPrice,
  formatTokenAmountForTrade,
  roundTokenAmount,
} from '@/lib/token-amount';

describe('roundTokenAmount', () => {
  it('rounds small-priced tokens down to whole tokens', () => {
    expect(roundTokenAmount('420444.905817', '0.00004236')).toBe('420444');
    expect(roundTokenAmount('1.9', '0.1')).toBe('1');
  });

  it('rounds larger-priced tokens to two decimals without exceeding the balance', () => {
    expect(roundTokenAmount('1.239', '2')).toBe('1.23');
    expect(roundTokenAmount('0.004', '2')).toBe('0.004');
  });

  it('keeps the original value when the market price is unknown', () => {
    expect(roundTokenAmount('1.234567', null)).toBe('1.234567');
  });
});

describe('formatTokenAmountForPrice', () => {
  it('shows whole tokens at or below ten cents', () => {
    expect(formatTokenAmountForPrice('123.456', '0.01')).toBe('123');
  });

  it('shows two decimals for expensive tokens', () => {
    expect(formatTokenAmountForPrice('1.239', '2')).toBe('1,23');
  });

  it('keeps small amounts visible instead of rounding them to zero', () => {
    expect(formatTokenAmountForPrice('0.004', '2')).toBe('0,004');
  });
});

describe('formatTokenAmountForTrade', () => {
  const plain = (value: string) => value.replace(/\u00a0/g, ' ');

  it('drops fractional noise for cheap and large amounts', () => {
    expect(plain(formatTokenAmountForTrade('420444.905817', '0.00004236'))).toBe('420 444');
    expect(plain(formatTokenAmountForTrade('5000.789', '2'))).toBe('5 000,7');
    expect(plain(formatTokenAmountForTrade('12345.9', '2'))).toBe('12 345');
  });

  it('keeps two decimals for expensive tokens', () => {
    expect(formatTokenAmountForTrade('1.239', '2')).toBe('1,23');
  });
});
