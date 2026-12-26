import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketDataService } from './market-data.service';

function createService(): MarketDataService {
  return new MarketDataService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { getRuntime: async () => ({ chartHistoryRefreshHours: 24 }) } as never,
  );
}

function imageResponse(body = 'icon'): Response {
  return {
    ok: true,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'image/png' : null),
    },
    arrayBuffer: async () => Buffer.from(body),
  } as unknown as Response;
}

const ICON_URL = 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png';

describe('MarketDataService.fetchIcon', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('serves repeated requests from the in-memory cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue(imageResponse());
    vi.stubGlobal('fetch', fetchMock);
    const service = createService();

    const first = await service.fetchIcon(ICON_URL);
    const second = await service.fetchIcon(ICON_URL);

    expect(first.body.toString()).toBe('icon');
    expect(second.body.toString()).toBe('icon');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('coalesces concurrent requests for the same icon', async () => {
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal('fetch', fetchMock);
    const service = createService();

    const first = service.fetchIcon(ICON_URL);
    const second = service.fetchIcon(ICON_URL);
    release(imageResponse());

    const [a, b] = await Promise.all([first, second]);
    expect(a.body.toString()).toBe('icon');
    expect(b.body.toString()).toBe('icon');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refetches after the 24-hour TTL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-11T00:00:00Z'));
    const fetchMock = vi.fn().mockResolvedValue(imageResponse());
    vi.stubGlobal('fetch', fetchMock);
    const service = createService();

    await service.fetchIcon(ICON_URL);
    vi.setSystemTime(new Date('2026-11-12T00:00:01Z'));
    await service.fetchIcon(ICON_URL);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects hosts outside the icon allowlist', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = createService();

    await expect(service.fetchIcon('https://example.com/icon.png')).rejects.toMatchObject({
      response: { code: 'VALIDATION_ERROR' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects non-image responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'text/html' },
        arrayBuffer: async () => Buffer.from('<html>'),
      }),
    );
    const service = createService();

    await expect(service.fetchIcon(ICON_URL)).rejects.toMatchObject({
      response: { code: 'VALIDATION_ERROR' },
    });
  });
});

describe('MarketDataService.getPriceHistory', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function candle(date: string, close: string) {
    return {
      date,
      openUsd: close,
      highUsd: close,
      lowUsd: close,
      closeUsd: close,
      volumeUsd: null,
    };
  }

  it('prefers GeckoTerminal candles and falls back to CoinGecko when they are shorter', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-14T00:00:00.000Z'));
    const gecko = { getDailyCandles: vi.fn().mockResolvedValue([candle('2026-11-13', '1.5')]) };
    const coingecko = {
      getDailyCandles: vi
        .fn()
        .mockResolvedValue([
          candle('2026-10-01', '0.9'),
          candle('2026-11-12', '1.2'),
          candle('2026-11-13', '1.5'),
        ]),
    };
    const service = new MarketDataService(
      {} as never,
      {} as never,
      coingecko as never,
      gecko as never,
      {} as never,
      { getRuntime: async () => ({ chartHistoryRefreshHours: 24 }) } as never,
    );

    const history = await service.getPriceHistory('bsc', '0xabc', 'token', 30);

    expect(gecko.getDailyCandles).toHaveBeenCalledWith('bsc', '0xabc', 365);
    expect(coingecko.getDailyCandles).toHaveBeenCalledWith('token', 365);
    expect(history.source).toBe('coingecko');
    // 2026-10-01 is outside the 30-day cutoff and must be filtered out.
    expect(history.points).toEqual([
      { date: '2026-11-12', priceUsd: '1.2' },
      { date: '2026-11-13', priceUsd: '1.5' },
    ]);
  });

  it('returns an empty series when no source has data', async () => {
    const service = new MarketDataService(
      {} as never,
      {} as never,
      { getDailyCandles: vi.fn().mockResolvedValue([]) } as never,
      { getDailyCandles: vi.fn().mockResolvedValue([]) } as never,
      {} as never,
      { getRuntime: async () => ({ chartHistoryRefreshHours: 24 }) } as never,
    );

    await expect(service.getPriceHistory('bsc', null, null, 90)).resolves.toEqual({
      source: 'none',
      points: [],
    });
  });
});

describe('MarketDataService.getIntradayHistory', () => {
  function candle(timestamp: string, close: string, source = 'geckoterminal') {
    return {
      openTime: new Date(timestamp),
      open: close,
      high: close,
      low: close,
      close,
      volumeUsd: null,
      source,
      quality: 'ok' as const,
    };
  }

  it('uses GeckoTerminal hourly candles and returns ISO timestamps', async () => {
    const gecko = {
      getOhlcvCandles: vi
        .fn()
        .mockResolvedValue([
          candle('2026-11-13T10:00:00.000Z', '1.2'),
          candle('2026-11-13T11:00:00.000Z', '1.3'),
        ]),
    };
    const coingecko = { getHourlyCandles: vi.fn() };
    const service = new MarketDataService(
      {} as never,
      {} as never,
      coingecko as never,
      gecko as never,
      {} as never,
      { getRuntime: async () => ({ chartHistoryRefreshHours: 24 }) } as never,
    );

    const history = await service.getIntradayHistory('bsc', '0xabc', 'token', 24);

    expect(gecko.getOhlcvCandles).toHaveBeenCalledWith('bsc', '0xabc', '1h', 48);
    expect(coingecko.getHourlyCandles).not.toHaveBeenCalled();
    expect(history.source).toBe('geckoterminal');
    expect(history.points).toEqual([
      { date: '2026-11-13T10:00:00.000Z', priceUsd: '1.2' },
      { date: '2026-11-13T11:00:00.000Z', priceUsd: '1.3' },
    ]);
  });

  it('falls back to CoinGecko hourly candles when Gecko has no data', async () => {
    const gecko = { getOhlcvCandles: vi.fn().mockResolvedValue([]) };
    const coingecko = {
      getHourlyCandles: vi
        .fn()
        .mockResolvedValue([
          candle('2026-11-13T10:00:00.000Z', '1.2', 'coingecko'),
          candle('2026-11-13T11:00:00.000Z', '1.3', 'coingecko'),
        ]),
    };
    const service = new MarketDataService(
      {} as never,
      {} as never,
      coingecko as never,
      gecko as never,
      {} as never,
      { getRuntime: async () => ({ chartHistoryRefreshHours: 24 }) } as never,
    );

    const history = await service.getIntradayHistory('bsc', '0xabc', 'token', 24);

    expect(coingecko.getHourlyCandles).toHaveBeenCalledWith('token', 1);
    expect(history.source).toBe('coingecko');
    expect(history.points).toHaveLength(2);
  });
});
