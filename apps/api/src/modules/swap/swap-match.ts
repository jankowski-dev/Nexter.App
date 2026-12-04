import { Decimal } from 'decimal.js';
import { NATIVE_ADDRESS } from './token-registry';

export interface MatchOrder {
  id: string;
  chain: string;
  walletAddress: string;
  tokenInAddress: string;
  tokenOutAddress: string;
  tokenInDecimals: number;
  tokenOutDecimals: number;
  amountIn: string;
  minOut: string;
  builtAt: Date;
  deadline: number | null;
}

export interface MatchTransfer {
  id: string;
  txHash: string;
  blockNumber: number;
  fromAddress: string;
  toAddress: string;
  assetAddress: string | null;
  amount: string;
}

export interface MatchTransaction {
  txHash: string;
  fromAddress: string;
  toAddress: string | null;
  blockNumber: number;
  value?: string;
}

export interface SwappedEvent {
  sender: string;
  srcToken: string;
  dstToken: string;
  dstReceiver: string;
  spentAmount: string;
  returnAmount: string;
}

export interface MatchEvidence {
  orderId: string;
  txHash: string;
  blockNumber: number;
  executedAmountIn: string;
  executedAmountOut: string;
  transferIds: string[];
  matchType: 'token_flow' | 'native_swapped_event';
}

function sameAddress(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function isNative(address: string): boolean {
  return sameAddress(address, NATIVE_ADDRESS);
}

function fromBaseUnits(raw: string, decimals: number): string {
  return new Decimal(raw).div(new Decimal(10).pow(decimals)).toFixed(decimals);
}

function baseUnits(value: string, decimals: number): bigint {
  if (/^0x[0-9a-f]+$/i.test(value)) return BigInt(value);
  return BigInt(new Decimal(value).mul(new Decimal(10).pow(decimals)).toFixed(0));
}

export function matchTokenFlow(
  order: MatchOrder,
  transfers: MatchTransfer[],
  tx: MatchTransaction,
): MatchEvidence | null {
  if (!sameAddress(tx.fromAddress, order.walletAddress)) return null;
  if (isNative(order.tokenOutAddress)) return null;

  const wallet = order.walletAddress;
  const forTx = transfers.filter((transfer) => sameAddress(transfer.txHash, tx.txHash));

  let spent: MatchTransfer | null = null;
  let executedAmountIn: string;

  if (isNative(order.tokenInAddress)) {
    const expected = baseUnits(order.amountIn, order.tokenInDecimals);

    let actual: bigint;
    try {
      actual = baseUnits(tx.value ?? '0', order.tokenInDecimals);
    } catch {
      return null;
    }

    if (actual !== expected) return null;
    executedAmountIn = fromBaseUnits(actual.toString(), order.tokenInDecimals);
  } else {
    spent =
      forTx.find(
        (transfer) =>
          sameAddress(transfer.fromAddress, wallet) &&
          transfer.assetAddress !== null &&
          sameAddress(transfer.assetAddress, order.tokenInAddress) &&
          new Decimal(transfer.amount)
            .div(new Decimal(10).pow(order.tokenInDecimals))
            .eq(order.amountIn),
      ) ?? null;

    if (!spent) return null;
    executedAmountIn = fromBaseUnits(spent.amount, order.tokenInDecimals);
  }

  const received =
    forTx.find(
      (transfer) =>
        sameAddress(transfer.toAddress, wallet) &&
        transfer.assetAddress !== null &&
        sameAddress(transfer.assetAddress, order.tokenOutAddress) &&
        new Decimal(transfer.amount)
          .div(new Decimal(10).pow(order.tokenOutDecimals))
          .gte(order.minOut),
    ) ?? null;

  if (!received) return null;

  return {
    orderId: order.id,
    txHash: tx.txHash.toLowerCase(),
    blockNumber: tx.blockNumber,
    executedAmountIn,
    executedAmountOut: fromBaseUnits(received.amount, order.tokenOutDecimals),
    transferIds: [spent?.id, received.id].filter((id): id is string => Boolean(id)),
    matchType: 'token_flow',
  };
}

export function matchNativeOutput(
  order: MatchOrder,
  swapped: SwappedEvent,
  tx?: { txHash: string; blockNumber: number },
): MatchEvidence | null {
  if (!isNative(order.tokenOutAddress)) return null;
  if (!sameAddress(swapped.sender, order.walletAddress)) return null;
  if (!sameAddress(swapped.dstReceiver, order.walletAddress)) return null;
  if (!sameAddress(swapped.srcToken, order.tokenInAddress)) return null;
  if (!sameAddress(swapped.dstToken, NATIVE_ADDRESS)) return null;

  const spent = new Decimal(swapped.spentAmount).div(new Decimal(10).pow(order.tokenInDecimals));

  if (!spent.eq(order.amountIn)) return null;

  const returned = new Decimal(swapped.returnAmount).div(
    new Decimal(10).pow(order.tokenOutDecimals),
  );

  if (returned.lt(order.minOut)) return null;

  return {
    orderId: order.id,
    txHash: tx?.txHash.toLowerCase() ?? '',
    blockNumber: tx?.blockNumber ?? 0,
    executedAmountIn: fromBaseUnits(swapped.spentAmount, order.tokenInDecimals),
    executedAmountOut: fromBaseUnits(swapped.returnAmount, order.tokenOutDecimals),
    transferIds: [],
    matchType: 'native_swapped_event',
  };
}
