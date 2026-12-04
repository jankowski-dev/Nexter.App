import { describe, expect, it } from 'vitest';
import { nextPhaseFromOrder, shouldPollSwapOrder } from './swap-order-state';

const accountingId = '11111111-1111-4111-8111-111111111111';

describe('swap order external updates', () => {
  it('polls while the wallet is stalled so a hash from another tab can settle it', () => {
    expect(shouldPollSwapOrder('signing', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('approval', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('wallet_stalled', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('submitting', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('confirming', 'order-1')).toBe(true);
    expect(shouldPollSwapOrder('idle', 'order-1')).toBe(false);
    expect(shouldPollSwapOrder('wallet_stalled', null)).toBe(false);
  });

  it('moves a stalled drawer to confirmation when the order was submitted elsewhere', () => {
    expect(
      nextPhaseFromOrder('wallet_stalled', { status: 'SUBMITTED', accountingTransactionId: null }),
    ).toBe('confirming');
    expect(
      nextPhaseFromOrder('wallet_stalled', { status: 'PENDING', accountingTransactionId: null }),
    ).toBe('confirming');
    expect(
      nextPhaseFromOrder('submitting', { status: 'SUBMITTED', accountingTransactionId: null }),
    ).toBe('confirming');
    expect(
      nextPhaseFromOrder('signing', { status: 'PENDING', accountingTransactionId: null }),
    ).toBe('confirming');
  });

  it('settles only after confirmation and accounting exist', () => {
    expect(
      nextPhaseFromOrder('confirming', {
        status: 'CONFIRMED',
        accountingTransactionId: accountingId,
      }),
    ).toBe('success');
    expect(
      nextPhaseFromOrder('wallet_stalled', {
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
      nextPhaseFromOrder('wallet_stalled', { status: 'CANCELLED', accountingTransactionId: null }),
    ).toBe('idle');
    expect(
      nextPhaseFromOrder('confirming', { status: 'FAILED', accountingTransactionId: null }),
    ).toBe('idle');
  });
});
