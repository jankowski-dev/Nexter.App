export const SWAP_RECOVERY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface RecoverableSwapOrderShape {
  status: string;
  txHash: string | null;
  createdAt: string;
  builtAt: string | null;
  chain?: string;
  tokenIn?: { address: string };
  tokenOut?: { address: string };
  amountIn?: string;
}

function sameTrade(left: RecoverableSwapOrderShape, right: RecoverableSwapOrderShape): boolean {
  return Boolean(
    left.chain &&
    right.chain &&
    left.chain === right.chain &&
    left.tokenIn?.address &&
    right.tokenIn?.address &&
    left.tokenIn.address.toLowerCase() === right.tokenIn.address.toLowerCase() &&
    left.tokenOut?.address &&
    right.tokenOut?.address &&
    left.tokenOut.address.toLowerCase() === right.tokenOut.address.toLowerCase() &&
    left.amountIn === right.amountIn,
  );
}

/**
 * A swap stuck in AWAITING_SIGNATURE has no hash on the server even though the
 * wallet may have broadcast it. Only recent orders are surfaced for recovery;
 * older ones are historical noise.
 */
export function selectRecoverableSwapOrders<T extends RecoverableSwapOrderShape>(
  orders: T[],
  now: number,
): T[] {
  const confirmed = orders.filter((order) => order.status === 'CONFIRMED' && Boolean(order.txHash));

  return orders.filter((order) => {
    if (order.txHash) return false;
    const recoverable =
      order.status === 'AWAITING_SIGNATURE' ||
      (order.status === 'CANCELLED' && Boolean(order.builtAt));
    if (!recoverable) return false;

    const createdAt = Date.parse(order.createdAt);
    if (!Number.isFinite(createdAt) || now - createdAt > SWAP_RECOVERY_WINDOW_MS) return false;

    // A canceled build that was followed by a confirmed swap of the same
    // chain/token pair/amount is an intermediate quote, not a lost transaction.
    if (order.status === 'CANCELLED') {
      const superseded = confirmed.some(
        (candidate) => Date.parse(candidate.createdAt) > createdAt && sameTrade(order, candidate),
      );
      if (superseded) return false;
    }

    return true;
  });
}
