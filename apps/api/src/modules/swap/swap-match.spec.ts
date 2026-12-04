import { describe, expect, it } from 'vitest';
import { NATIVE_ADDRESS } from './token-registry';
import {
  matchNativeOutput,
  matchTokenFlow,
  type MatchOrder,
  type MatchTransaction,
  type MatchTransfer,
} from './swap-match';

const wallet = '0x1111111111111111111111111111111111111111';
const other = '0x2222222222222222222222222222222222222222';
const tokenIn = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const tokenOut = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';
const txHash = `0x${'a'.repeat(64)}`;

const order: MatchOrder = {
  id: 'order-1',
  chain: 'bsc',
  walletAddress: wallet,
  tokenInAddress: tokenIn,
  tokenOutAddress: tokenOut,
  tokenInDecimals: 18,
  tokenOutDecimals: 18,
  amountIn: '1.000000000000000000',
  minOut: '1.990000000000000000',
  builtAt: new Date('2026-12-04T10:00:00Z'),
  deadline: 1_796_000_300,
};

function transfer(overrides: Partial<MatchTransfer> = {}): MatchTransfer {
  return {
    id: 'transfer-1',
    txHash,
    blockNumber: 100,
    fromAddress: wallet,
    toAddress: wallet,
    assetAddress: tokenIn,
    amount: '1000000000000000000',
    ...overrides,
  };
}

const tx: MatchTransaction = {
  txHash,
  fromAddress: wallet,
  toAddress: '0x6131b5fae19ea4f9d964eac0408e4408b66337b5',
  blockNumber: 100,
};

describe('swap token-flow matcher', () => {
  it('matches a token flow even when the wallet build changed', () => {
    const spent = transfer();
    const received = transfer({
      id: 'transfer-2',
      toAddress: wallet,
      fromAddress: other,
      assetAddress: tokenOut,
      amount: '2000000000000000000',
    });

    const evidence = matchTokenFlow(order, [spent, received], tx);

    expect(evidence).toEqual(
      expect.objectContaining({
        orderId: order.id,
        txHash,
        executedAmountIn: '1.000000000000000000',
        executedAmountOut: '2.000000000000000000',
        transferIds: ['transfer-1', 'transfer-2'],
        matchType: 'token_flow',
      }),
    );
  });

  it('rejects a transfer from another wallet', () => {
    const spent = transfer({ fromAddress: other });
    const received = transfer({
      fromAddress: other,
      toAddress: wallet,
      assetAddress: tokenOut,
      amount: '2000000000000000000',
    });

    expect(matchTokenFlow(order, [spent, received], tx)).toBeNull();
  });

  it('rejects wrong tokens and an output below minOut', () => {
    const spent = transfer({ assetAddress: tokenOut });
    const received = transfer({
      toAddress: wallet,
      fromAddress: other,
      assetAddress: tokenOut,
      amount: '1000000000000000000',
    });

    expect(matchTokenFlow(order, [spent, received], tx)).toBeNull();
  });

  it('matches native input when tx.value equals the order amount', () => {
    const nativeOrder: MatchOrder = {
      ...order,
      tokenInAddress: NATIVE_ADDRESS,
      tokenInDecimals: 18,
    };
    const received = transfer({
      fromAddress: other,
      toAddress: wallet,
      assetAddress: tokenOut,
      amount: '2000000000000000000',
    });
    const nativeTx: MatchTransaction = {
      ...tx,
      value: '0xde0b6b3a7640000',
    };

    expect(matchTokenFlow(nativeOrder, [received], nativeTx)).toEqual(
      expect.objectContaining({
        executedAmountIn: '1.000000000000000000',
        executedAmountOut: '2.000000000000000000',
        matchType: 'token_flow',
      }),
    );
  });

  it('matches a native output through the router Swapped event', () => {
    const nativeOrder: MatchOrder = {
      ...order,
      tokenOutAddress: NATIVE_ADDRESS,
      tokenOutDecimals: 18,
    };

    const evidence = matchNativeOutput(nativeOrder, {
      sender: wallet,
      srcToken: tokenIn,
      dstToken: NATIVE_ADDRESS,
      dstReceiver: wallet,
      spentAmount: '1000000000000000000',
      returnAmount: '2000000000000000000',
    });

    expect(evidence).toEqual(
      expect.objectContaining({
        executedAmountIn: '1.000000000000000000',
        executedAmountOut: '2.000000000000000000',
        matchType: 'native_swapped_event',
      }),
    );
  });

  it('rejects a native output below minOut or sent to another wallet', () => {
    const nativeOrder: MatchOrder = {
      ...order,
      tokenOutAddress: NATIVE_ADDRESS,
      tokenOutDecimals: 18,
    };
    const base = {
      sender: wallet,
      srcToken: tokenIn,
      dstToken: NATIVE_ADDRESS,
      dstReceiver: wallet,
      spentAmount: '1000000000000000000',
      returnAmount: '1000000000000000000',
    };

    expect(matchNativeOutput(nativeOrder, base)).toBeNull();
    expect(
      matchNativeOutput(nativeOrder, {
        ...base,
        returnAmount: '2000000000000000000',
        dstReceiver: other,
      }),
    ).toBeNull();
  });
});
