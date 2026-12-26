import {
  pendingOrderSchema,
  pendingOrdersResponseSchema,
  type PendingOrder,
  type PendingOrderCreateRequest,
  type PendingOrdersResponse,
  type PendingOrderUpdateRequest,
} from '@nexter/contracts';
import { apiFetch, apiPatch, apiPost } from './core';

export async function fetchPendingOrders(): Promise<PendingOrdersResponse> {
  return apiFetch('/api/v1/pending-orders', {}, pendingOrdersResponseSchema);
}

export async function createPendingOrder(body: PendingOrderCreateRequest): Promise<PendingOrder> {
  return apiPost('/api/v1/pending-orders', body, pendingOrderSchema);
}

export async function updatePendingOrder(
  id: string,
  body: PendingOrderUpdateRequest,
): Promise<PendingOrder> {
  return apiPatch(`/api/v1/pending-orders/${id}`, body, pendingOrderSchema);
}
