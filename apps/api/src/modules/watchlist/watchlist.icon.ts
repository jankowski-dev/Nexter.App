import type { MarketDataService } from '../market-data/market-data.service';

export async function fetchIcon(
  marketData: MarketDataService,
  url: string,
): Promise<{ body: Buffer; contentType: string }> {
  return marketData.fetchIcon(url);
}
