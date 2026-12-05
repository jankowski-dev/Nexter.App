import { describe, expect, it } from 'vitest';
import { Decimal } from '../../shared/money/decimal';
import { affordableBuyUsd, buySlippageUsd, sellSlippageUsd } from './bot-math';

describe('bot math', () => {
  it('reserves the fee when cash is the limiting side', () => {
    const usd = affordableBuyUsd(new Decimal(200), new Decimal(100), 25);

    expect(usd.lt(100)).toBe(true);
    expect(usd.mul(new Decimal('1.0025')).lte(100)).toBe(true);
    expect(usd.toFixed(8)).toBe('99.75062344');
  });

  it('uses the target when it fits with the fee', () => {
    const usd = affordableBuyUsd(new Decimal(50), new Decimal(100), 25);

    expect(usd.toFixed(8)).toBe('50.00000000');
  });

  it('returns a positive buy slippage cost', () => {
    const usd = new Decimal(100);
    const amount = usd.div(new Decimal('1.001'));
    const slippage = buySlippageUsd(usd, amount, new Decimal(1));

    expect(slippage.gt(0)).toBe(true);
    expect(slippage.toFixed(8)).toBe('0.09990010');
  });

  it('returns a positive sell slippage cost', () => {
    const slippage = sellSlippageUsd(new Decimal(100), new Decimal(1), new Decimal('99.9'));

    expect(slippage.toFixed(8)).toBe('0.10000000');
  });
});
