import type { SwapOrderDetail } from '@nexter/contracts';
import { isSwapSettled } from './swap-execution';

/** The on-chain execution phases that can own a swap order in the drawer. */
export type SwapExecutionPhase =
  | 'idle'
  | 'quoting'
  | 'building'
  | 'approval'
  | 'signing'
  | 'waiting_network'
  | 'submitting'
  | 'submit_failed'
  | 'confirming'
  | 'accounting'
  | 'success'
  | 'not_found'
  | 'action_required';

/**
 * Poll while the server may still be learning about the transaction. A lost
 * wallet response is expected; the server reconciler is the source of truth.
 */
export function shouldPollSwapOrder(
  phase: SwapExecutionPhase,
  orderId: string | null | undefined,
): boolean {
  return (
    Boolean(orderId) &&
    [
      'signing',
      'approval',
      'waiting_network',
      'submitting',
      'confirming',
      'accounting',
      'not_found',
    ].includes(phase)
  );
}

/**
 * Translate an externally refreshed order into the next drawer phase.
 * `null` means "no phase change"; the order may still be pending.
 */
export function nextPhaseFromOrder(
  phase: SwapExecutionPhase,
  order: Pick<SwapOrderDetail, 'status' | 'accountingTransactionId'> & {
    reconciliationState?: SwapOrderDetail['reconciliationState'] | null;
  },
): SwapExecutionPhase | null {
  if (phase === 'idle' || phase === 'success') return null;
  if (isSwapSettled(order)) return 'success';

  switch (order.reconciliationState) {
    case 'DONE':
      return isSwapSettled(order) ? 'success' : 'accounting';
    case 'NOT_FOUND':
      return 'not_found';
    case 'ACTION_REQUIRED':
    case 'REPAIRING':
      return 'action_required';
    case 'MATCHED':
    case 'ACCOUNTING':
      return 'accounting';
    default:
      break;
  }

  if (order.status === 'SUBMITTED' || order.status === 'PENDING' || order.status === 'CONFIRMED') {
    return phase === 'confirming' ? null : 'confirming';
  }

  if (order.reconciliationState === 'CHAIN_UNKNOWN' || order.reconciliationState === 'PENDING') {
    return 'waiting_network';
  }

  if (order.status === 'FAILED' || order.status === 'CANCELLED') return 'idle';

  return null;
}
