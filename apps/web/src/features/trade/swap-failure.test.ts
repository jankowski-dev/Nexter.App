import type { SwapOrderSummary } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import { failedSwapMessage, recentFailedSwapOrders } from './swap-failure';

const now = Date.parse('2026-12-06T18:30:00.000Z');

function order(
  overrides: Partial<Pick<SwapOrderSummary, 'status' | 'createdAt' | 'reconciliationError'>>,
): SwapOrderSummary {
  return {
    status: 'FAILED',
    createdAt: '2026-12-06T18:05:23.750Z',
    reconciliationError: 'receipt_failed',
    ...overrides,
  } as SwapOrderSummary;
}

describe('recentFailedSwapOrders', () => {
  it('keeps a failed swap from the last 24 hours', () => {
    expect(recentFailedSwapOrders([order({})], now)).toHaveLength(1);
  });

  it('drops stale failed swaps and non-failed orders', () => {
    expect(recentFailedSwapOrders([order({ createdAt: '2026-12-05T17:00:00.000Z' })], now)).toEqual(
      [],
    );
    expect(recentFailedSwapOrders([order({ status: 'CONFIRMED' })], now)).toEqual([]);
  });
});

describe('failedSwapMessage', () => {
  it('states that tokens were not spent for a reverted receipt', () => {
    expect(failedSwapMessage(order({}))).toContain('токены не списаны');
    expect(failedSwapMessage(order({ reconciliationError: 'SWAP_ONCHAIN_REVERTED' }))).toContain(
      'токены не списаны',
    );
  });

  it('uses a neutral message for other failures', () => {
    expect(failedSwapMessage(order({ reconciliationError: 'hash_mismatch' }))).toBe(
      'Обмен не исполнен и не учтён.',
    );
  });
});
