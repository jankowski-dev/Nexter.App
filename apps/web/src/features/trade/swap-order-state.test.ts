import { describe, expect, it } from 'vitest';
import { nextPhaseFromOrder, shouldPollSwapOrder } from './swap-order-state';

const accountingId = '11111111-1111-4111-8111-111111111111';

describe('swap order external updates', () => {
  it('polls while the wallet is waiting or the server is reconciling', () => {
    expect(shouldPollSwapOrder('signing', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('approval', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('waiting_network', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('submitting', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('confirming', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('accounting', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('not_found', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('idle', 'order-1')).toBe(false);
    expect(shouldPollSwapOrder('waiting_network', null)).toBe(false);
  });

  it('moves a stalled drawer to confirmation when the order was submitted elsewhere', () => {
    expect(
      nextPhaseFromOrder('waiting_network', { status: 'SUBMITTED', accountingTransactionId: null }),
    ).toBe('confirming');
    expect(
      nextPhaseFromOrder('waiting_network', { status: 'PENDING', accountingTransactionId: null }),
    ).toBe('confirming');
    expect(
      nextPhaseFromOrder('submitting', { status: 'SUBMITTED', accountingTransactionId: null }),
    ).toBe('confirming');
    expect(
      nextPhaseFromOrder('signing', { status: 'PENDING', accountingTransactionId: null }),
    ).toBe('confirming');
  });

  it('maps reconciliation states to human phases', () => {
    expect(
      nextPhaseFromOrder('waiting_network', {
        status: 'AWAITING_SIGNATURE',
        reconciliationState: 'CHAIN_UNKNOWN',
        accountingTransactionId: null,
      }),
    ).toBe('waiting_network');
    expect(
      nextPhaseFromOrder('confirming', {
        status: 'AWAITING_SIGNATURE',
        reconciliationState: 'NOT_FOUND',
        accountingTransactionId: null,
      }),
    ).toBe('not_found');
    expect(
      nextPhaseFromOrder('confirming', {
        status: 'AWAITING_SIGNATURE',
        reconciliationState: 'ACTION_REQUIRED',
        accountingTransactionId: null,
      }),
    ).toBe('action_required');
    expect(
      nextPhaseFromOrder('confirming', {
        status: 'CONFIRMED',
        reconciliationState: 'ACCOUNTING',
        accountingTransactionId: null,
      }),
    ).toBe('accounting');
  });

  it('settles only after confirmation and accounting exist', () => {
    expect(
      nextPhaseFromOrder('confirming', {
        status: 'CONFIRMED',
        reconciliationState: 'DONE',
        accountingTransactionId: accountingId,
      }),
    ).toBe('success');
    expect(
      nextPhaseFromOrder('waiting_network', {
        status: 'CONFIRMED',
        accountingTransactionId: null,
      }),
    ).toBe('confirming');
  });

  it('does not reset an idle or settled drawer from stale order data', () => {
    expect(
      nextPhaseFromOrder('idle', { status: 'FAILED', accountingTransactionId: null }),
    ).toBeNull();
    expect(
      nextPhaseFromOrder('success', { status: 'CANCELLED', accountingTransactionId: null }),
    ).toBeNull();
    expect(
      nextPhaseFromOrder('confirming', { status: 'SUBMITTED', accountingTransactionId: null }),
    ).toBeNull();
  });

  it('returns to idle when an active order failed or was cancelled', () => {
    expect(
      nextPhaseFromOrder('waiting_network', {
        status: 'CANCELLED',
        accountingTransactionId: null,
      }),
    ).toBe('idle');
    expect(
      nextPhaseFromOrder('confirming', { status: 'FAILED', accountingTransactionId: null }),
    ).toBe('idle');
  });
});
