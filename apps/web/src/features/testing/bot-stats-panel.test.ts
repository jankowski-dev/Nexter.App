import { describe, expect, it } from 'vitest';
import { averageTokenProfitFactor, tokenProfitFactor } from './bot-stats-panel';

const row = (grossProfitUsd: string, grossLossUsd: string) => ({
  grossProfitUsd,
  grossLossUsd,
});

describe('tokenProfitFactor', () => {
  it('divides token profit by token loss', () => {
    expect(tokenProfitFactor(row('150', '50'))).toBe('3.00');
    expect(tokenProfitFactor(row('0', '50'))).toBe('0.00');
    expect(tokenProfitFactor(row('150', '0'))).toBeNull();
  });
});

describe('averageTokenProfitFactor', () => {
  it('averages only tokens with a non-zero loss', () => {
    expect(
      averageTokenProfitFactor([
        { ...row('150', '50'), asset: { id: 'one' } } as never,
        { ...row('30', '10'), asset: { id: 'two' } } as never,
        { ...row('500', '0'), asset: { id: 'three' } } as never,
      ]),
    ).toBe('3.00');
  });

  it('returns null when no token has a loss', () => {
    expect(
      averageTokenProfitFactor([{ ...row('500', '0'), asset: { id: 'one' } } as never]),
    ).toBeNull();
  });
});
