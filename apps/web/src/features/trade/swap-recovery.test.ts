import { describe, expect, it } from 'vitest';
import { selectRecoverableSwapOrders } from './swap-recovery';

const now = Date.parse('2026-11-26T16:00:00.000Z');

function order(
  overrides: Partial<{
    id: string;
    status: string;
    txHash: string | null;
    createdAt: string;
    builtAt: string | null;
    chain: string;
    tokenIn: { address: string };
    tokenOut: { address: string };
    amountIn: string;
  }>,
) {
  return {
    id: 'order-1',
    status: 'AWAITING_SIGNATURE',
    txHash: null,
    createdAt: '2026-11-26T15:53:58.000Z',
    builtAt: '2026-11-26T15:53:59.000Z',
    chain: 'bsc',
    tokenIn: { address: '0x1111111111111111111111111111111111111111' },
    tokenOut: { address: '0x2222222222222222222222222222222222222222' },
    amountIn: '100',
    ...overrides,
  };
}

describe('selectRecoverableSwapOrders', () => {
  it('keeps a recent awaiting-signature order without a hash', () => {
    expect(selectRecoverableSwapOrders([order({})], now)).toHaveLength(1);
  });

  it('drops orders that already have a hash or another status', () => {
    expect(selectRecoverableSwapOrders([order({ txHash: `0x${'a'.repeat(64)}` })], now)).toEqual(
      [],
    );
    expect(selectRecoverableSwapOrders([order({ status: 'SUBMITTED' })], now)).toEqual([]);
  });

  it('keeps a recently cancelled order that had a build', () => {
    expect(selectRecoverableSwapOrders([order({ status: 'CANCELLED' })], now)).toHaveLength(1);
    expect(
      selectRecoverableSwapOrders([order({ status: 'CANCELLED', builtAt: null })], now),
    ).toEqual([]);
  });

  it('hides a cancelled quote superseded by a confirmed swap of the same trade', () => {
    const cancelled = order({
      status: 'CANCELLED',
      createdAt: '2026-11-26T15:35:49.000Z',
    });
    const confirmed = order({
      id: 'order-2',
      status: 'CONFIRMED',
      txHash: `0x${'b'.repeat(64)}`,
      createdAt: '2026-11-26T15:36:28.000Z',
      builtAt: '2026-11-26T15:36:29.000Z',
    });
    expect(selectRecoverableSwapOrders([cancelled, confirmed], now)).toEqual([]);
  });

  it('keeps a cancelled quote when the later confirmed swap has another amount', () => {
    const cancelled = order({ status: 'CANCELLED' });
    const confirmed = order({
      id: 'order-2',
      status: 'CONFIRMED',
      txHash: `0x${'b'.repeat(64)}`,
      createdAt: '2026-11-26T15:56:28.000Z',
      amountIn: '120',
    });
    expect(selectRecoverableSwapOrders([cancelled, confirmed], now)).toHaveLength(1);
  });

  it('drops awaiting-signature orders older than the recovery window', () => {
    expect(
      selectRecoverableSwapOrders([order({ createdAt: '2026-11-18T15:53:58.000Z' })], now),
    ).toEqual([]);
    expect(
      selectRecoverableSwapOrders([order({ createdAt: '2026-11-20T16:00:01.000Z' })], now),
    ).toHaveLength(1);
  });
});
