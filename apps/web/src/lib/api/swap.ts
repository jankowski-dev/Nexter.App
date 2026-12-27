import {
  approvalBuildResponseSchema,
  swapBalancesResponseSchema,
  swapBuildResponseSchema,
  swapConfigResponseSchema,
  swapOrderDetailSchema,
  swapOrdersResponseSchema,
  swapPreviewSchema,
  tokenApprovalSchema,
  type ApprovalBuildResponse,
  type SwapChainCode,
  type SwapBuildResponse,
  type SwapBalancesResponse,
  type SwapConfigResponse,
  type SwapOrderDetail,
  type SwapOrdersResponse,
  type SwapPreview,
  type TokenApproval,
} from '@nexter/contracts';
import { apiFetch, apiPost, queryString } from './core';

export async function fetchSwapBalances(params: {
  chain: 'bsc' | 'ethereum';
  wallet: string;
}): Promise<SwapBalancesResponse> {
  return apiFetch(`/api/v1/swap/balances${queryString(params)}`, {}, swapBalancesResponseSchema);
}

export async function fetchSwapConfig(): Promise<SwapConfigResponse> {
  return apiFetch('/api/v1/swap/config', {}, swapConfigResponseSchema);
}

export async function quoteSwap(body: {
  chain: SwapChainCode;
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  accountId?: string;
  slippageBps?: number;
  walletAddress?: string;
  closeGroupIds?: string[];
  stopLossPct?: number | null;
  takeProfitPct?: number | null;
}): Promise<SwapOrderDetail> {
  return apiPost('/api/v1/swap/quote', body, swapOrderDetailSchema);
}

export async function previewSwap(
  body: {
    chain: SwapChainCode;
    tokenIn: string;
    tokenOut: string;
    amountIn: string;
    accountId?: string;
    slippageBps?: number;
    walletAddress?: string;
    closeGroupIds?: string[];
    stopLossPct?: number | null;
    takeProfitPct?: number | null;
  },
  signal?: AbortSignal,
): Promise<SwapPreview> {
  return apiPost('/api/v1/swap/preview', body, swapPreviewSchema, signal);
}

export async function buildSwap(
  orderId: string,
  walletAddress: string,
): Promise<SwapBuildResponse> {
  return apiPost('/api/v1/swap/build', { orderId, walletAddress }, swapBuildResponseSchema);
}

export async function readySwap(orderId: string): Promise<SwapBuildResponse> {
  return apiPost(`/api/v1/swap/orders/${orderId}/ready`, {}, swapBuildResponseSchema);
}

export async function markSwapSigning(orderId: string): Promise<SwapOrderDetail> {
  return apiPost(`/api/v1/swap/orders/${orderId}/signing`, {}, swapOrderDetailSchema);
}

export async function cancelSwapSigning(orderId: string): Promise<SwapOrderDetail> {
  return apiPost(`/api/v1/swap/orders/${orderId}/signing/cancel`, {}, swapOrderDetailSchema);
}

export async function cancelSwap(orderId: string): Promise<SwapOrderDetail> {
  return apiPost(`/api/v1/swap/orders/${orderId}/cancel`, {}, swapOrderDetailSchema);
}

export async function submitSwap(orderId: string, txHash: string): Promise<SwapOrderDetail> {
  return apiPost(`/api/v1/swap/orders/${orderId}/submitted`, { txHash }, swapOrderDetailSchema);
}

/** Find the exact broadcast transaction by owner/router/calldata and adopt its hash. */
export async function recoverSwap(orderId: string): Promise<SwapOrderDetail> {
  return apiPost(`/api/v1/swap/orders/${orderId}/recover`, {}, swapOrderDetailSchema);
}

export async function fetchSwapOrder(orderId: string): Promise<SwapOrderDetail> {
  return apiFetch(`/api/v1/swap/orders/${orderId}`, {}, swapOrderDetailSchema);
}

export async function fetchSwapOrders(
  params: { status?: string; reconciliationState?: string; limit?: number } = {},
): Promise<SwapOrdersResponse> {
  return apiFetch(`/api/v1/swap/orders${queryString(params)}`, {}, swapOrdersResponseSchema);
}

export async function resolveSwapOrder(
  orderId: string,
  body:
    | { action: 'confirm'; txHash: string }
    | { action: 'reject' }
    | { action: 'manual'; transactionId: string },
): Promise<SwapOrderDetail> {
  return apiPost(`/api/v1/swap/orders/${orderId}/resolve`, body, swapOrderDetailSchema);
}

export async function buildSwapApproval(orderId: string): Promise<ApprovalBuildResponse> {
  return apiPost('/api/v1/swap/approvals/build', { orderId }, approvalBuildResponseSchema);
}

export async function submitSwapApproval(
  approvalId: string,
  txHash: string,
): Promise<TokenApproval> {
  return apiPost(`/api/v1/swap/approvals/${approvalId}/submitted`, { txHash }, tokenApprovalSchema);
}
