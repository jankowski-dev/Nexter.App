import { describe, expect, it } from 'vitest';
import { swapReconciliationStateSchema, swapResolveRequestSchema } from './swap';

describe('swap reconciliation contracts', () => {
  it('accepts every reconciliation state', () => {
    for (const state of [
      'PENDING',
      'MATCHED',
      'ACCOUNTING',
      'DONE',
      'NOT_FOUND',
      'CHAIN_UNKNOWN',
      'REPAIRING',
      'ACTION_REQUIRED',
      'MANUALLY_SETTLED',
      'LEGACY',
      'FAILED',
    ]) {
      expect(swapReconciliationStateSchema.parse(state)).toBe(state);
    }
  });

  it('parses the three resolve actions', () => {
    expect(swapResolveRequestSchema.parse({ action: 'reject' })).toEqual({ action: 'reject' });
    expect(
      swapResolveRequestSchema.parse({
        action: 'confirm',
        txHash: `0x${'a'.repeat(64)}`,
      }).action,
    ).toBe('confirm');
    expect(
      swapResolveRequestSchema.parse({
        action: 'manual',
        transactionId: '00000000-0000-4000-8000-000000000001',
      }).action,
    ).toBe('manual');
  });
});
