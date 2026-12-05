import type { SwapOrderSummary } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import { isProcessingOrder } from './swap-recovery-panel';

function order(
  overrides: Partial<Pick<SwapOrderSummary, 'status' | 'reconciliationState'>>,
): SwapOrderSummary {
  return {
    status: 'PENDING',
    reconciliationState: 'PENDING',
    ...overrides,
  } as SwapOrderSummary;
}

describe('isProcessingOrder', () => {
  it('keeps active reconciliation states visible', () => {
    expect(isProcessingOrder(order({ status: 'PENDING', reconciliationState: 'PENDING' }))).toBe(
      true,
    );
    expect(
      isProcessingOrder(order({ status: 'CONFIRMED', reconciliationState: 'REPAIRING' })),
    ).toBe(true);
  });

  it('hides terminal and unsigned orders', () => {
    expect(isProcessingOrder(order({ status: 'CANCELLED', reconciliationState: 'PENDING' }))).toBe(
      false,
    );
    expect(isProcessingOrder(order({ status: 'FAILED', reconciliationState: 'PENDING' }))).toBe(
      false,
    );
    expect(isProcessingOrder(order({ status: 'QUOTED', reconciliationState: 'PENDING' }))).toBe(
      false,
    );
    expect(isProcessingOrder(order({ status: 'EXPIRED', reconciliationState: 'PENDING' }))).toBe(
      false,
    );
  });
});
