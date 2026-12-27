import { z } from 'zod';
import { assetSchema, transactionSubtypeSchema } from './accounting';

export const reportsQuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export const reportPeriodSchema = z.object({
  from: z.iso.date().nullable(),
  to: z.iso.date().nullable(),
  timezone: z.string().min(1),
});

export const reportSummarySchema = z.object({
  realizedPnlUsd: z.string(),
  grossProfitUsd: z.string(),
  grossLossUsd: z.string(),
  profitFactor: z.string().nullable(),
  winningTrades: z.number().int().nonnegative(),
  losingTrades: z.number().int().nonnegative(),
  winRatePct: z.string().nullable(),
  feesUsd: z.string(),
  gasUsd: z.string(),
  depositsUsd: z.string(),
  withdrawalsUsd: z.string(),
  netDepositsUsd: z.string(),
  netPnlUsd: z.string(),
  incomeUsd: z.string(),
  adjustmentsUsd: z.string(),
  transactionsCount: z.number().int().nonnegative(),
  tradesCount: z.number().int().nonnegative(),
});

export const reportMonthSchema = z.object({
  month: z.string(),
  realizedPnlUsd: z.string(),
  feesUsd: z.string(),
  gasUsd: z.string(),
  depositsUsd: z.string(),
  withdrawalsUsd: z.string(),
  incomeUsd: z.string(),
  adjustmentsUsd: z.string(),
  netPnlUsd: z.string(),
  transactionsCount: z.number().int().nonnegative(),
});

export const reportAssetSchema = z.object({
  asset: assetSchema,
  realizedPnlUsd: z.string(),
  grossProfitUsd: z.string(),
  grossLossUsd: z.string(),
  profitFactor: z.string().nullable(),
  winningTrades: z.number().int().nonnegative(),
  losingTrades: z.number().int().nonnegative(),
  proceedsUsd: z.string(),
  costBasisUsd: z.string(),
  consumptionsCount: z.number().int().nonnegative(),
  tradesCount: z.number().int().nonnegative(),
  lastDisposalAt: z.iso.datetime(),
});

export const reportOperationSchema = z.object({
  subtype: transactionSubtypeSchema,
  count: z.number().int().nonnegative(),
  feesUsd: z.string(),
});

export const reportsResponseSchema = z.object({
  period: reportPeriodSchema,
  summary: reportSummarySchema,
  monthly: z.array(reportMonthSchema),
  byAsset: z.array(reportAssetSchema),
  operations: z.array(reportOperationSchema),
});

export const statisticsPresetSchema = z.enum(['day', 'week', 'month', 'ytd', 'year', 'all']);

export const statisticsQuerySchema = z.object({
  preset: statisticsPresetSchema.default('all'),
});

export const statisticsTradeRecordSchema = z.object({
  tradeGroupId: z.uuid(),
  symbol: z.string(),
  realizedPnlUsd: z.string(),
  returnPct: z.string().nullable(),
  occurredAt: z.iso.datetime(),
});

export const statisticsSummarySchema = reportSummarySchema.extend({
  volumeUsd: z.string(),
  averageWinUsd: z.string().nullable(),
  averageLossUsd: z.string().nullable(),
  expectancyUsd: z.string().nullable(),
  averageHoldingDays: z.string().nullable(),
  activeDays: z.number().int().nonnegative(),
  maxDrawdownPct: z.string().nullable(),
  capitalStartUsd: z.string().nullable(),
  capitalEndUsd: z.string().nullable(),
  bestTrade: statisticsTradeRecordSchema.nullable(),
  worstTrade: statisticsTradeRecordSchema.nullable(),
});

export const statisticsAssetSchema = reportAssetSchema.extend({
  sharePct: z.string(),
  winRatePct: z.string().nullable(),
});

export const statisticsBucketSchema = z.object({
  key: z.string(),
  label: z.string(),
  realizedPnlUsd: z.string(),
  feesUsd: z.string(),
  gasUsd: z.string(),
  depositsUsd: z.string(),
  withdrawalsUsd: z.string(),
  netPnlUsd: z.string(),
  tradesCount: z.number().int().nonnegative(),
});

export const statisticsEquityPointSchema = z.object({
  at: z.iso.datetime(),
  label: z.string(),
  equityUsd: z.string(),
  cashUsd: z.string(),
  positionsValueUsd: z.string(),
});

export const statisticsComparisonSchema = z.object({
  periodFrom: z.iso.date(),
  periodTo: z.iso.date(),
  realizedPnlDeltaUsd: z.string(),
  netPnlDeltaUsd: z.string(),
  volumeDeltaUsd: z.string(),
  tradesDelta: z.number().int(),
  winRateDeltaPp: z.string().nullable(),
  profitFactorDelta: z.string().nullable(),
});

export const statisticsResponseSchema = z.object({
  preset: statisticsPresetSchema,
  period: reportPeriodSchema,
  comparisonPeriod: z.object({ from: z.iso.date(), to: z.iso.date() }).nullable(),
  summary: statisticsSummarySchema,
  comparison: statisticsComparisonSchema.nullable(),
  series: z.object({
    equity: z.array(statisticsEquityPointSchema),
    buckets: z.array(statisticsBucketSchema),
  }),
  byAsset: z.array(statisticsAssetSchema),
  operations: z.array(reportOperationSchema),
});

export type StatisticsPreset = z.infer<typeof statisticsPresetSchema>;
export type StatisticsQuery = z.infer<typeof statisticsQuerySchema>;
export type StatisticsTradeRecord = z.infer<typeof statisticsTradeRecordSchema>;
export type StatisticsSummary = z.infer<typeof statisticsSummarySchema>;
export type StatisticsAsset = z.infer<typeof statisticsAssetSchema>;
export type StatisticsBucket = z.infer<typeof statisticsBucketSchema>;
export type StatisticsEquityPoint = z.infer<typeof statisticsEquityPointSchema>;
export type StatisticsComparison = z.infer<typeof statisticsComparisonSchema>;
export type StatisticsResponse = z.infer<typeof statisticsResponseSchema>;

export type ReportsQuery = z.infer<typeof reportsQuerySchema>;
export type ReportPeriod = z.infer<typeof reportPeriodSchema>;
export type ReportSummary = z.infer<typeof reportSummarySchema>;
export type ReportMonth = z.infer<typeof reportMonthSchema>;
export type ReportAsset = z.infer<typeof reportAssetSchema>;
export type ReportOperation = z.infer<typeof reportOperationSchema>;
export type ReportsResponse = z.infer<typeof reportsResponseSchema>;
