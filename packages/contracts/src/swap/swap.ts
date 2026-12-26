import { z } from 'zod';
import { positiveDecimalSchema } from '../accounting/accounting';
import { pageMetaSchema } from '../shared/pagination';

export const swapStatusSchema = z.enum([
  'QUOTED',
  'BUILT',
  'APPROVAL_REQUIRED',
  'READY',
  'AWAITING_SIGNATURE',
  'SUBMITTED',
  'PENDING',
  'CONFIRMED',
  'FAILED',
  'REPLACED',
  'DROPPED',
  'EXPIRED',
  'CANCELLED',
]);

export const swapReconciliationStateSchema = z.enum([
  'PENDING',
  'MATCHED',
  'ACCOUNTING',
  'DONE',
  'NOT_FOUND',
  'CHAIN_UNKNOWN',
  'REPAIRING',
  'ACTION_REQUIRED',
  'MANUALLY_SETTLED',
  'LEGACY',
  'FAILED',
]);

export const swapChainCodeSchema = z.enum(['bsc', 'ethereum']);

export const swapTokenSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  decimals: z.number().int().min(0).max(36),
  native: z.boolean(),
});

export const swapChainConfigSchema = z.object({
  code: swapChainCodeSchema,
  chainId: z.number().int().positive(),
  name: z.string(),
  tokens: z.array(swapTokenSchema),
  rpcConfigured: z.boolean(),
  executionEnabled: z.boolean(),
});

export const swapConfigResponseSchema = z.object({
  enabled: z.boolean(),
  killSwitch: z.boolean(),
  providerConfigured: z.boolean(),
  providerMode: z.enum(['gateway', 'fallback']),
  walletConnectProjectId: z.string().nullable(),
  buildEnabled: z.boolean(),
  executionEnabled: z.boolean(),
  rpcConfigured: z.boolean(),
  walletAllowlistConfigured: z.boolean(),
  chains: z.array(swapChainConfigSchema),
  quoteTtlSeconds: z.number().int().positive(),
  maxPriceImpactBps: z.number().int().nonnegative(),
  stepUpThresholdUsd: z.string(),
  defaultSlippageBps: z.number().int().positive(),
  maxSlippageBps: z.number().int().positive(),
});

export const swapBalanceQuerySchema = z.object({
  chain: swapChainCodeSchema,
  wallet: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
});

export const swapTokenBalanceSchema = z.object({
  symbol: z.string(),
  address: z.string(),
  decimals: z.number().int().min(0).max(36),
  balance: z.string().nullable(),
});

export const swapBalancesResponseSchema = z.object({
  chain: swapChainCodeSchema,
  wallet: z.string(),
  balances: z.array(swapTokenBalanceSchema),
});

export const swapQuoteRequestSchema = z
  .object({
    chain: swapChainCodeSchema,
    tokenIn: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
    tokenOut: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
    amountIn: positiveDecimalSchema,
    accountId: z.uuid().optional(),
    slippageBps: z.number().int().min(1).max(200).optional(),
    walletAddress: z
      .string()
      .regex(/^0x[0-9a-fA-F]{40}$/)
      .optional(),
    closeGroupIds: z
      .array(z.uuid())
      .min(1)
      .max(50)
      .refine((ids) => new Set(ids).size === ids.length, 'Duplicate close group ids')
      .optional(),
    stopLossPct: z.number().min(1).max(90).nullable().optional(),
    takeProfitPct: z.number().min(1).max(1000).nullable().optional(),
  })
  .refine((value) => value.tokenIn.toLowerCase() !== value.tokenOut.toLowerCase(), {
    message: 'tokenIn and tokenOut must differ',
    path: ['tokenOut'],
  });

export const swapPreviewSchema = z.object({
  chain: swapChainCodeSchema,
  tokenIn: swapTokenSchema,
  tokenOut: swapTokenSchema,
  amountIn: z.string(),
  amountOut: z.string(),
  minOut: z.string(),
  slippageBps: z.number().int(),
  priceImpactBps: z.number().int().nullable(),
  amountInUsd: z.string().nullable(),
  amountOutUsd: z.string().nullable(),
  gasUsd: z.string().nullable(),
  routeId: z.string().nullable(),
  fetchedAt: z.iso.datetime(),
});

export const swapOrderSummarySchema = z.object({
  id: z.uuid(),
  chain: swapChainCodeSchema,
  walletAddress: z.string().nullable(),
  tokenIn: swapTokenSchema,
  tokenOut: swapTokenSchema,
  amountIn: z.string(),
  amountOut: z.string(),
  executedAmountIn: z.string().nullable(),
  executedAmountOut: z.string().nullable(),
  accountId: z.uuid().nullable(),
  amountInUsd: z.string().nullable(),
  amountOutUsd: z.string().nullable(),
  minOut: z.string(),
  slippageBps: z.number().int(),
  priceImpactBps: z.number().int().nullable(),
  gasUsd: z.string().nullable(),
  routeId: z.string().nullable(),
  status: swapStatusSchema,
  reconciliationState: swapReconciliationStateSchema,
  reconciliationCheckedAt: z.iso.datetime().nullable(),
  reconciliationError: z.string().nullable(),
  matchedBy: z.enum(['wallet', 'watcher', 'manual']).nullable(),
  quoteExpiresAt: z.iso.datetime(),
  builtAt: z.iso.datetime().nullable(),
  builtBlockNumber: z.number().int().nullable(),
  deadline: z.number().int().nullable(),
  submittedAt: z.iso.datetime().nullable(),
  confirmedAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  confirmations: z.number().int().nonnegative(),
  txHash: z.string().nullable(),
  blockNumber: z.number().int().nullable(),
  networkFeeWei: z.string().nullable(),
  networkFeeUsd: z.string().nullable(),
  accountingTransactionId: z.uuid().nullable(),
  tradeGroupId: z.uuid().nullable(),
  stopLossPct: z.string().nullable(),
  takeProfitPct: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const swapOrderDetailSchema = swapOrderSummarySchema.extend({
  routerAddress: z.string().nullable(),
  calldata: z.string().nullable(),
  transactionValue: z.string().nullable(),
  gasEstimate: z.string().nullable(),
  closeGroupIds: z.array(z.uuid()),
  errors: z.array(z.string()),
  events: z.array(
    z.object({
      id: z.uuid(),
      type: z.string(),
      payload: z.unknown(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export const swapOrdersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().min(1).optional(),
  status: swapStatusSchema.optional(),
  reconciliationState: swapReconciliationStateSchema.optional(),
});

export const swapOrdersResponseSchema = z.object({
  data: z.array(swapOrderSummarySchema),
  page: pageMetaSchema,
});

export const swapBuildRequestSchema = z.object({
  orderId: z.uuid(),
  walletAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
});

export const swapSubmitRequestSchema = z.object({
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

export const swapResolveRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('confirm'),
    txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  }),
  z.object({ action: z.literal('reject') }),
  z.object({
    action: z.literal('manual'),
    transactionId: z.uuid(),
  }),
]);

export const tokenApprovalSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  chain: swapChainCodeSchema,
  walletAddress: z.string(),
  tokenAddress: z.string(),
  spenderAddress: z.string(),
  amountWei: z.string(),
  status: z.enum(['BUILT', 'SUBMITTED', 'CONFIRMED', 'FAILED', 'CANCELLED']),
  txHash: z.string().nullable(),
  blockNumber: z.number().int().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  submittedAt: z.iso.datetime().nullable(),
  confirmedAt: z.iso.datetime().nullable(),
});

export const approvalBuildRequestSchema = z.object({
  orderId: z.uuid(),
});

export const approvalSubmittedRequestSchema = z.object({
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

export const approvalBuildResponseSchema = z.object({
  approval: tokenApprovalSchema,
  to: z.string(),
  value: z.string(),
  calldata: z.string(),
  simulation: z.object({
    success: z.boolean(),
    revertReason: z.string().nullable(),
    gasEstimate: z.string().nullable(),
  }),
  /** Buffered, actionable gas limit for the approval transaction. */
  gasLimit: z.string().nullable(),
});

export const approvalsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().min(1).optional(),
});

export const approvalsResponseSchema = z.object({
  data: z.array(tokenApprovalSchema),
  page: pageMetaSchema,
});

export const swapBuildResponseSchema = swapOrderDetailSchema.extend({
  approvalRequired: z.boolean(),
  allowance: z.string().nullable(),
  simulation: z
    .object({
      success: z.boolean(),
      revertReason: z.string().nullable(),
      gasEstimate: z.string().nullable(),
    })
    .nullable(),
  /** Buffered, actionable gas limit for the swap transaction. */
  gasLimit: z.string().nullable(),
  validation: z.array(
    z.object({
      check: z.string(),
      passed: z.boolean(),
      detail: z.string().nullable(),
    }),
  ),
});

export type SwapStatus = z.infer<typeof swapStatusSchema>;
export type SwapReconciliationState = z.infer<typeof swapReconciliationStateSchema>;
export type SwapChainCode = z.infer<typeof swapChainCodeSchema>;
export type SwapToken = z.infer<typeof swapTokenSchema>;
export type SwapChainConfig = z.infer<typeof swapChainConfigSchema>;
export type SwapConfigResponse = z.infer<typeof swapConfigResponseSchema>;
export type SwapBalanceQuery = z.infer<typeof swapBalanceQuerySchema>;
export type SwapTokenBalance = z.infer<typeof swapTokenBalanceSchema>;
export type SwapBalancesResponse = z.infer<typeof swapBalancesResponseSchema>;
export type SwapQuoteRequest = z.infer<typeof swapQuoteRequestSchema>;
export type SwapOrderSummary = z.infer<typeof swapOrderSummarySchema>;
export type SwapOrderDetail = z.infer<typeof swapOrderDetailSchema>;
export type SwapOrdersQuery = z.infer<typeof swapOrdersQuerySchema>;
export type SwapPreview = z.infer<typeof swapPreviewSchema>;
export type SwapOrdersResponse = z.infer<typeof swapOrdersResponseSchema>;
export type SwapBuildRequest = z.infer<typeof swapBuildRequestSchema>;
export type SwapSubmitRequest = z.infer<typeof swapSubmitRequestSchema>;
export type SwapResolveRequest = z.infer<typeof swapResolveRequestSchema>;
export type TokenApproval = z.infer<typeof tokenApprovalSchema>;
export type ApprovalBuildRequest = z.infer<typeof approvalBuildRequestSchema>;
export type ApprovalSubmittedRequest = z.infer<typeof approvalSubmittedRequestSchema>;
export type ApprovalBuildResponse = z.infer<typeof approvalBuildResponseSchema>;
export type ApprovalsQuery = z.infer<typeof approvalsQuerySchema>;
export type ApprovalsResponse = z.infer<typeof approvalsResponseSchema>;
export type SwapBuildResponse = z.infer<typeof swapBuildResponseSchema>;
