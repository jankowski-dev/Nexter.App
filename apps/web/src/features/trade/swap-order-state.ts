import type { SwapOrderDetail } from '@nexter/contracts';
import { isSwapSettled } from './swap-execution';

/** The on-chain execution phases that can own a swap order in the drawer. */
export type SwapExecutionPhase =
  | 'idle'
  | 'quoting'
  | 'building'
  | 'approval'
  | 'signing'
  | 'wallet_stalled'
  | 'submitting'
  | 'submit_failed'
  | 'confirming'
  | 'success';

/**
 * The order can be updated outside the drawer (for example, the owner pasted
 * the hash in the recovery panel on the orders page). Poll it while the drawer
 * is waiting for the wallet or for confirmation, so an external update cannot
 * leave the drawer stuck with a disabled hash form.
 */
export function shouldPollSwapOrder(
  phase: SwapExecutionPhase,
  orderId: string | null | undefined,
): boolean {
  return (
    Boolean(orderId) &&
    ['signing', 'approval', 'wallet_stalled', 'submitting', 'confirming'].includes(phase)
  );
}

/**
 * Translate an externally refreshed order into the next drawer phase.
 * `null` means "no phase change"; the order may still be pending.
 */
export function nextPhaseFromOrder(
  phase: SwapExecutionPhase,
  order: Pick<SwapOrderDetail, 'status' | 'accountingTransactionId'>,
): SwapExecutionPhase | null {
  if (phase === 'idle' || phase === 'success') return null;
  if (isSwapSettled(order)) return 'success';

  if (order.status === 'SUBMITTED' || order.status === 'PENDING' || order.status === 'CONFIRMED') {
    return phase === 'confirming' ? null : 'confirming';
  }

  if (order.status === 'FAILED' || order.status === 'CANCELLED') return 'idle';

  return null;
}
