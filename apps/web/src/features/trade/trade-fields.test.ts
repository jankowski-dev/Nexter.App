import { describe, expect, it } from 'vitest';
import {
  clampDelayedShift,
  delayedTriggerPrice,
  syncBuyFromToken,
  syncBuyFromUsd,
  syncSellFromToken,
  syncSellFromUsd,
} from './trade-fields';

describe('buy field sync', () => {
  it('derives token quantity from USD and back', () => {
    expect(syncBuyFromUsd('100', '2')).toEqual({ amountUsd: '100', tokenAmount: '50' });
    expect(syncBuyFromToken('2.5', '4')).toEqual({ amountUsd: '10', tokenAmount: '2.5' });
  });

  it('clears the dependent field when price or primary value is unusable', () => {
    expect(syncBuyFromUsd('100', null)).toEqual({ amountUsd: '100', tokenAmount: '' });
    expect(syncBuyFromUsd('100', '0')).toEqual({ amountUsd: '100', tokenAmount: '' });
    expect(syncBuyFromToken('2', null)).toEqual({ amountUsd: '', tokenAmount: '2' });
    expect(syncBuyFromUsd('', '2')).toEqual({ amountUsd: '', tokenAmount: '' });
    expect(syncBuyFromToken('0', '2')).toEqual({ amountUsd: '', tokenAmount: '' });
  });
});

describe('sell field sync', () => {
  it('derives USD from tokens and back', () => {
    expect(syncSellFromToken('50', '2')).toEqual({ tokenAmount: '50', usdAmount: '100' });
    expect(syncSellFromUsd('100', '2')).toEqual({ tokenAmount: '50', usdAmount: '100' });
  });

  it('clears the dependent field without a positive price', () => {
    expect(syncSellFromToken('50', null)).toEqual({ tokenAmount: '50', usdAmount: '' });
    expect(syncSellFromUsd('100', '0')).toEqual({ tokenAmount: '', usdAmount: '100' });
  });
});

describe('delayed shift', () => {
  it('computes a discount-only trigger price', () => {
    expect(delayedTriggerPrice('100', 5)).toBe('95');
    expect(delayedTriggerPrice('100', 10)).toBe('90');
    expect(delayedTriggerPrice('100', 0)).toBe('100');
    expect(delayedTriggerPrice(null, 5)).toBeNull();
    expect(delayedTriggerPrice('0', 5)).toBeNull();
  });

  it('clamps shift to 0..90 integer percent', () => {
    expect(clampDelayedShift(95)).toBe(90);
    expect(clampDelayedShift(-5)).toBe(0);
    expect(clampDelayedShift(5.4)).toBe(5);
    expect(clampDelayedShift(Number.NaN)).toBe(5);
  });
});
