import { describe, expect, it } from 'vitest';
import { roundSwapTokenAmount } from './token-trade-drawer';

describe('roundSwapTokenAmount', () => {
  it('rounds small-priced tokens down to whole tokens', () => {
    expect(roundSwapTokenAmount('420444.905817', '0.00004236')).toBe('420444');
    expect(roundSwapTokenAmount('1.9', '0.1')).toBe('1');
  });

  it('rounds larger-priced tokens to two decimals without exceeding the balance', () => {
    expect(roundSwapTokenAmount('1.239', '2')).toBe('1.23');
    expect(roundSwapTokenAmount('0.004', '2')).toBe('0.004');
  });

  it('keeps the original value when the market price is unknown', () => {
    expect(roundSwapTokenAmount('1.234567', null)).toBe('1.234567');
  });
});
