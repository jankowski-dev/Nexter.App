import {
  botDetailResponseSchema,
  botEquityResponseSchema,
  botEventsResponseSchema,
  botStrategiesResponseSchema,
  botSignalsResponseSchema,
  botTelemetryResponseSchema,
  botTradeSummariesResponseSchema,
  botTradesResponseSchema,
  botAggregateStatsSchema,
  tradingBotsResponseSchema,
  type BotAggregateStats,
  type BotCreateRequest,
  type BotDetailResponse,
  type BotStatsPeriod,
  type BotEquityResponse,
  type BotEventsResponse,
  type BotSignalsResponse,
  type BotStrategiesResponse,
  type BotTelemetryResponse,
  type BotTradeSummariesResponse,
  type BotTradesResponse,
  type BotUpdateRequest,
  type TradingBotsResponse,
} from '@nexter/contracts';
import { apiDelete, apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchBotStrategies(): Promise<BotStrategiesResponse> {
  return apiFetch('/api/v1/trading-bots/strategies', {}, botStrategiesResponseSchema);
}

export async function fetchTradingBots(
  includeArchived = false,
  period?: BotStatsPeriod,
): Promise<TradingBotsResponse> {
  return apiFetch(
    `/api/v1/trading-bots/bots?includeArchived=${includeArchived ? 'true' : 'false'}${
      period ? `&period=${period}` : ''
    }`,
    {},
    tradingBotsResponseSchema,
  );
}

export async function fetchTradingBotStats(period: BotStatsPeriod): Promise<BotAggregateStats> {
  return apiFetch(`/api/v1/trading-bots/stats?period=${period}`, {}, botAggregateStatsSchema);
}

export async function fetchTradingBot(id: string): Promise<BotDetailResponse> {
  return apiFetch(`/api/v1/trading-bots/bots/${id}`, {}, botDetailResponseSchema);
}

export async function createTradingBot(body: BotCreateRequest): Promise<BotDetailResponse> {
  return apiPost('/api/v1/trading-bots/bots', body, botDetailResponseSchema);
}

export async function updateTradingBot(
  id: string,
  body: BotUpdateRequest,
): Promise<BotDetailResponse> {
  return apiPatch(`/api/v1/trading-bots/bots/${id}`, body, botDetailResponseSchema);
}

export async function startTradingBot(id: string): Promise<BotDetailResponse> {
  return apiPost(`/api/v1/trading-bots/bots/${id}/start`, {}, botDetailResponseSchema);
}

export async function stopTradingBot(id: string): Promise<BotDetailResponse> {
  return apiPost(`/api/v1/trading-bots/bots/${id}/stop`, {}, botDetailResponseSchema);
}

export async function resetTradingBot(id: string): Promise<BotDetailResponse> {
  return apiPost(`/api/v1/trading-bots/bots/${id}/reset`, {}, botDetailResponseSchema);
}

export async function closeTradingBotPositions(id: string): Promise<BotDetailResponse> {
  return apiPost(`/api/v1/trading-bots/bots/${id}/close-positions`, {}, botDetailResponseSchema);
}

export async function deleteTradingBot(id: string): Promise<void> {
  await apiDelete(`/api/v1/trading-bots/bots/${id}`);
}

export async function fetchBotTradeSummaries(id: string): Promise<BotTradeSummariesResponse> {
  return apiFetch(
    `/api/v1/trading-bots/bots/${id}/trade-summaries`,
    {},
    botTradeSummariesResponseSchema,
  );
}

export async function fetchBotTrades(
  id: string,
  limit = 100,
  offset = 0,
): Promise<BotTradesResponse> {
  return apiFetch(
    `/api/v1/trading-bots/bots/${id}/trades${queryString({ limit, offset })}`,
    {},
    botTradesResponseSchema,
  );
}

export async function fetchBotEvents(
  id: string,
  limit = 100,
  offset = 0,
): Promise<BotEventsResponse> {
  return apiFetch(
    `/api/v1/trading-bots/bots/${id}/events${queryString({ limit, offset })}`,
    {},
    botEventsResponseSchema,
  );
}

export async function fetchBotEquity(
  id: string,
  limit = 500,
  offset = 0,
  days?: number,
): Promise<BotEquityResponse> {
  return apiFetch(
    `/api/v1/trading-bots/bots/${id}/equity${queryString({ limit, offset, days })}`,
    {},
    botEquityResponseSchema,
  );
}

export async function fetchBotSignals(id: string): Promise<BotSignalsResponse> {
  return apiFetch(`/api/v1/trading-bots/bots/${id}/signals`, {}, botSignalsResponseSchema);
}

export async function fetchBotTelemetry(
  id: string,
  from?: string,
  to?: string,
): Promise<BotTelemetryResponse> {
  return apiFetch(
    `/api/v1/trading-bots/bots/${id}/telemetry${queryString({ from, to })}`,
    {},
    botTelemetryResponseSchema,
  );
}
