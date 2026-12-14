import { describe, expect, it } from 'vitest';
import { validateManualOrderInput } from './manual-order-form';

describe('validateManualOrderInput', () => {
  it('requires positive token and quote amounts', () => {
    expect(
      validateManualOrderInput({
        side: 'buy',
        tokenAmount: '2',
        quoteAmount: '10',
        symbol: 'BASED',
      }),
    ).toBeNull();
    expect(
      validateManualOrderInput({
        side: 'buy',
        tokenAmount: '',
        quoteAmount: '10',
        symbol: 'BASED',
      }),
    ).toBe('Введите положительные количества.');
    expect(
      validateManualOrderInput({
        side: 'buy',
        tokenAmount: '2',
        quoteAmount: '0',
        symbol: 'BASED',
      }),
    ).toBe('Введите положительные количества.');
  });

  it('rejects selling more than the remaining trade amount', () => {
    expect(
      validateManualOrderInput({
        side: 'sell',
        tokenAmount: '11',
        quoteAmount: '20',
        remainingAmount: '10',
        symbol: 'BASED',
        marketPriceUsd: '2',
      }),
    ).toBe('Нельзя продать больше остатка: 10 BASED.');
    expect(
      validateManualOrderInput({
        side: 'sell',
        tokenAmount: '5',
        quoteAmount: '10',
        remainingAmount: '10',
        symbol: 'BASED',
        marketPriceUsd: '2',
      }),
    ).toBeNull();
  });
});
