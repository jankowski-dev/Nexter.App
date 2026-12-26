import {
  dashboardActivePositionsSchema,
  dashboardAllocationSchema,
  dashboardDataQualitySchema,
  dashboardPnlSchema,
  dashboardRecentTradesSchema,
  dashboardSummarySchema,
  equityCurveSchema,
  equitySeriesSchema,
  portfolioSnapshotSchema,
  type DashboardActivePositions,
  type DashboardAllocation,
  type DashboardDataQuality,
  type DashboardPnl,
  type DashboardRecentTrades,
  type DashboardSummary,
  type EquityCurve,
  type EquitySeries,
  type EquitySeriesRange,
  type PortfolioSnapshot,
} from '@nexter/contracts';
import { apiFetch, apiPost } from './core';

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  return apiFetch('/api/v1/dashboard/summary', {}, dashboardSummarySchema);
}

export async function fetchDashboardAllocation(): Promise<DashboardAllocation> {
  return apiFetch('/api/v1/dashboard/allocation', {}, dashboardAllocationSchema);
}

export async function fetchDashboardPnl(): Promise<DashboardPnl> {
  return apiFetch('/api/v1/dashboard/pnl', {}, dashboardPnlSchema);
}

export async function fetchDashboardActivePositions(): Promise<DashboardActivePositions> {
  return apiFetch('/api/v1/dashboard/active-positions', {}, dashboardActivePositionsSchema);
}

export async function fetchDashboardRecentTrades(): Promise<DashboardRecentTrades> {
  return apiFetch('/api/v1/dashboard/recent-trades', {}, dashboardRecentTradesSchema);
}

export async function fetchDashboardDataQuality(): Promise<DashboardDataQuality> {
  return apiFetch('/api/v1/dashboard/data-quality', {}, dashboardDataQualitySchema);
}

export async function fetchEquityCurve(): Promise<EquityCurve> {
  return apiFetch('/api/v1/dashboard/equity-curve', {}, equityCurveSchema);
}

export async function fetchEquitySeries(range: EquitySeriesRange): Promise<EquitySeries> {
  return apiFetch('/api/v1/dashboard/equity-series?range=' + range, {}, equitySeriesSchema);
}

export async function capturePortfolioSnapshot(): Promise<PortfolioSnapshot> {
  return apiPost('/api/v1/dashboard/snapshot', {}, portfolioSnapshotSchema);
}
