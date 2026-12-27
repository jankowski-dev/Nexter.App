import { describe, expect, it } from 'vitest';
import { buyAmountIn, convertTradeInput, isPositivePrice } from './trade-amount';

describe('buyAmountIn', () => {
  it('passes stable input through trimmed', () => {
    expect(buyAmountIn('stable', ' 12.50 ', '2')).toBe('12.50');
    expect(buyAmountIn('stable', '0', '2')).toBeNull();
    expect(buyAmountIn('stable', 'abc', '2')).toBeNull();
  });

  it('converts token quantity to stable amount using price', () => {
    expect(buyAmountIn('token', '2.5', '4', 6)).toBe('10');
    expect(buyAmountIn('token', '0.333333333', '3', 2)).toBe('0.99');
    expect(buyAmountIn('token', '0.000001', '0.0000001', 6)).toBeNull();
  });

  it('requires a positive price for token input', () => {
    expect(buyAmountIn('token', '2', null)).toBeNull();
    expect(buyAmountIn('token', '2', '0')).toBeNull();
  });
});

describe('isPositivePrice', () => {
  it('rejects missing, zero, negative and malformed prices', () => {
    expect(isPositivePrice('0.5')).toBe(true);
    expect(isPositivePrice(null)).toBe(false);
    expect(isPositivePrice('')).toBe(false);
    expect(isPositivePrice('0')).toBe(false);
    expect(isPositivePrice('-1')).toBe(false);
    expect(isPositivePrice('abc')).toBe(false);
  });
});

describe('convertTradeInput', () => {
  it('converts stable to token and back', () => {
    expect(convertTradeInput('100', 'stable', 'token', '2')).toBe('50');
    expect(convertTradeInput('2.5', 'token', 'stable', '4')).toBe('10');
    expect(convertTradeInput('50', 'stable', 'token', '2')).toBe('25');
  });

  it('returns empty when price is missing or value is invalid', () => {
    expect(convertTradeInput('10', 'stable', 'token', null)).toBe('');
    expect(convertTradeInput('', 'stable', 'token', '2')).toBe('');
    expect(convertTradeInput('abc', 'stable', 'token', '2')).toBe('');
    expect(convertTradeInput('10', 'stable', 'stable', '2')).toBe('10');
  });
});
