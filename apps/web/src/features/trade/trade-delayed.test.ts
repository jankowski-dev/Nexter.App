import { describe, expect, it } from 'vitest';
import {
  editDelayedAmount,
  editDelayedPrice,
  editDelayedQuantity,
  toggleDelayedUnit,
  validateDelayedOrder,
  type DelayedDraft,
} from './trade-delayed';

const base: DelayedDraft = { amountUsd: '100', triggerPrice: '', quantity: '', unit: 'stable' };

describe('delayed order editing', () => {
  it('keeps stable amount fixed while editing trigger price and derives quantity', () => {
    const withPrice = editDelayedPrice(base, '2');
    expect(withPrice).toEqual({
      amountUsd: '100',
      triggerPrice: '2',
      quantity: '50',
      unit: 'stable',
    });
    const withNewPrice = editDelayedPrice(withPrice, '4');
    expect(withNewPrice.amountUsd).toBe('100');
    expect(withNewPrice.quantity).toBe('25');
  });

  it('in token mode derives USD amount from quantity and trigger price', () => {
    const tokenDraft: DelayedDraft = {
      amountUsd: '100',
      triggerPrice: '2',
      quantity: '10',
      unit: 'token',
    };
    const repriced = editDelayedPrice(tokenDraft, '3');
    expect(repriced).toEqual({
      amountUsd: '30',
      triggerPrice: '3',
      quantity: '10',
      unit: 'token',
    });
    const requantified = editDelayedQuantity(tokenDraft, '7');
    expect(requantified).toEqual({
      amountUsd: '14',
      triggerPrice: '2',
      quantity: '7',
      unit: 'token',
    });
  });

  it('clearing the primary input clears the derived order without corrupting price', () => {
    const draft: DelayedDraft = {
      amountUsd: '20',
      triggerPrice: '2',
      quantity: '10',
      unit: 'token',
    };
    const cleared = editDelayedQuantity(draft, '');
    expect(cleared.quantity).toBe('');
    expect(cleared.amountUsd).toBe('');
    expect(cleared.triggerPrice).toBe('2');

    const stableCleared = editDelayedAmount(
      { amountUsd: '100', triggerPrice: '2', quantity: '50', unit: 'stable' },
      '',
    );
    expect(stableCleared.amountUsd).toBe('');
    expect(stableCleared.quantity).toBe('');
    expect(stableCleared.triggerPrice).toBe('2');
  });

  it('toggles units with consistent conversion using trigger or market price', () => {
    const fromStable = toggleDelayedUnit(
      { amountUsd: '100', triggerPrice: '2', quantity: '50', unit: 'stable' },
      null,
    );
    expect(fromStable.unit).toBe('token');
    expect(fromStable.quantity).toBe('50');
    expect(fromStable.amountUsd).toBe('100');

    const fromToken = toggleDelayedUnit(
      { amountUsd: '100', triggerPrice: '', quantity: '10', unit: 'token' },
      '4',
    );
    expect(fromToken.unit).toBe('stable');
    expect(fromToken.amountUsd).toBe('40');
    expect(fromToken.triggerPrice).toBe('');
  });

  it('validates only the currently displayed primary input and derives payload values', () => {
    expect(validateDelayedOrder(base)).toBeNull();
    expect(
      validateDelayedOrder({ amountUsd: '100', triggerPrice: '2', quantity: '50', unit: 'stable' }),
    ).toEqual({ amountUsd: '100', triggerPrice: '2', quantity: '50' });
    expect(
      validateDelayedOrder({ amountUsd: '', triggerPrice: '2', quantity: '10', unit: 'stable' }),
    ).toBeNull();
    expect(
      validateDelayedOrder({ amountUsd: '999', triggerPrice: '2', quantity: '10', unit: 'token' }),
    ).toEqual({ amountUsd: '20', triggerPrice: '2', quantity: '10' });
    expect(
      validateDelayedOrder({ amountUsd: '999', triggerPrice: '', quantity: '10', unit: 'token' }),
    ).toBeNull();
  });
});
