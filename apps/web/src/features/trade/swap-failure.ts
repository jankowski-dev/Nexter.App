import type { SwapOrderSummary } from '@nexter/contracts';

export const FAILED_SWAP_WINDOW_MS = 24 * 60 * 60 * 1000;

export function recentFailedSwapOrders(
  orders: readonly SwapOrderSummary[],
  now = Date.now(),
): SwapOrderSummary[] {
  const cutoff = now - FAILED_SWAP_WINDOW_MS;
  return orders.filter(
    (order) => order.status === 'FAILED' && new Date(order.createdAt).getTime() >= cutoff,
  );
}

export function failedSwapMessage(order: SwapOrderSummary): string {
  const reason = order.reconciliationError ?? '';
  if (reason === 'receipt_failed' || reason === 'SWAP_ONCHAIN_REVERTED') {
    return 'Сеть отклонила транзакцию — токены не списаны.';
  }
  return 'Обмен не исполнен и не учтён.';
}
