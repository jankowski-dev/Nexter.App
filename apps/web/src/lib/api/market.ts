import { marketTickerResponseSchema, type MarketTickerResponse } from '@nexter/contracts';
import { apiFetch } from './core';

export async function fetchMarketTicker(): Promise<MarketTickerResponse> {
  return apiFetch('/api/v1/market/ticker', {}, marketTickerResponseSchema);
}
