import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { iconForAudit, toContract } from './watchlist.shared';
import { WatchlistService } from './watchlist.service';

const PUBLIC_METHODS = [
  'list',
  'create',
  'update',
  'archive',
  'fromContract',
  'searchToken',
  'fetchIcon',
  'chart',
  'listGroups',
  'createGroup',
  'updateGroup',
  'deleteGroup',
] as const;

function createDbStub(rows: unknown[]) {
  const limit = vi.fn(async () => rows);
  const where = vi.fn(() => ({ limit }));
  const secondJoin = vi.fn(() => ({ where }));
  const firstJoin = vi.fn(() => ({ innerJoin: secondJoin }));
  const from = vi.fn(() => ({ innerJoin: firstJoin }));
  const select = vi.fn(() => ({ from }));
  return { db: { select }, select, limit };
}

function createService(
  options: {
    db?: unknown;
    audit?: unknown;
    marketData?: unknown;
    pricing?: unknown;
    swapTokens?: unknown;
  } = {},
) {
  const audit = options.audit ?? { log: vi.fn() };
  const marketData = options.marketData ?? {
    fetchIcon: vi.fn(),
    search: vi.fn(),
    getIntradayHistory: vi.fn(),
    getPriceHistory: vi.fn(),
  };
  const pricing = options.pricing ?? { list: vi.fn(), latestForAssets: vi.fn() };
  const swapTokens = options.swapTokens ?? { refresh: vi.fn() };
  const db = options.db ?? createDbStub([]).db;
  const service = new WatchlistService(
    db as never,
    audit as never,
    marketData as never,
    pricing as never,
    swapTokens as never,
  );
  return { service, audit, marketData, pricing, swapTokens };
}

describe('WatchlistService characterization', () => {
  it('keeps the public method surface', () => {
    for (const method of PUBLIC_METHODS) {
      expect(typeof WatchlistService.prototype[method]).toBe('function');
    }
  });

  it('delegates fetchIcon to MarketDataService', async () => {
    const icon = { body: Buffer.from('png'), contentType: 'image/png' };
    const fetchIcon = vi.fn(async () => icon);
    const { service } = createService({ marketData: { fetchIcon } });

    await expect(service.fetchIcon('https://example.com/icon.png')).resolves.toBe(icon);
    expect(fetchIcon).toHaveBeenCalledWith('https://example.com/icon.png');
  });

  it('delegates searchToken with chain and address', async () => {
    const result = { results: [], source: 'coingecko', query: '0xabc' };
    const search = vi.fn(async () => result);
    const { service } = createService({ marketData: { search } });

    await expect(
      service.searchToken('user-1', { chain: 'bsc', address: '0xabc' } as never),
    ).resolves.toBe(result);
    expect(search).toHaveBeenCalledWith('user-1', 'bsc', '0xabc');
  });

  it('throws NOT_FOUND when chart entry is missing', async () => {
    const dbStub = createDbStub([]);
    const { service } = createService({ db: dbStub.db });

    const error = await service.chart('user-1', 'entry-1', 7).catch((caught) => caught);
    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getResponse()).toEqual({
      code: 'NOT_FOUND',
      message: 'Watchlist entry not found',
    });
  });

  it('prefers hourly intraday history for 1 day on BSC contract address', async () => {
    const row = {
      assetId: 'asset-1',
      bscContractAddress: '0xbsc',
      ethereumContractAddress: '0xeth',
      contractAddress: '0xasset',
      coingeckoId: 'coingecko-id',
      chainCode: 'bsc',
    };
    const points = [
      { date: '2026-12-25 10:00', priceUsd: '1.0' },
      { date: '2026-12-25 11:00', priceUsd: '1.1' },
    ];
    const getIntradayHistory = vi.fn(async () => ({ source: 'geckoterminal', points }));
    const getPriceHistory = vi.fn();
    const { service } = createService({
      db: createDbStub([row]).db,
      marketData: { getIntradayHistory, getPriceHistory },
    });

    await expect(service.chart('user-1', 'entry-1', 1)).resolves.toEqual({
      days: 1,
      source: 'geckoterminal',
      granularity: 'hour',
      points,
    });
    expect(getIntradayHistory).toHaveBeenCalledWith('bsc', '0xbsc', 'coingecko-id', 24);
    expect(getPriceHistory).not.toHaveBeenCalled();
  });

  it('falls back to daily history on Ethereum when intraday is too short', async () => {
    const row = {
      assetId: 'asset-1',
      bscContractAddress: '0xbsc',
      ethereumContractAddress: '0xeth',
      contractAddress: '0xasset',
      coingeckoId: null,
      chainCode: 'ethereum',
    };
    const dailyPoints = [
      { date: '2026-12-20', priceUsd: '2.0' },
      { date: '2026-12-21', priceUsd: '2.5' },
    ];
    const getIntradayHistory = vi.fn(async () => ({
      source: 'coingecko',
      points: [{ date: '2026-12-25 10:00', priceUsd: '2.1' }],
    }));
    const getPriceHistory = vi.fn(async () => ({ source: 'coingecko', points: dailyPoints }));
    const { service } = createService({
      db: createDbStub([row]).db,
      marketData: { getIntradayHistory, getPriceHistory },
    });

    await expect(service.chart('user-1', 'entry-1', 7)).resolves.toEqual({
      days: 7,
      source: 'coingecko',
      granularity: 'day',
      points: dailyPoints,
    });
    expect(getIntradayHistory).toHaveBeenCalledWith('ethereum', '0xeth', null, 168);
    expect(getPriceHistory).toHaveBeenCalledWith('ethereum', '0xeth', null, 7);
  });

  it('maps an entry contract with derived previous price and metrics', () => {
    const row = {
      entry: {
        id: 'entry-1',
        groupId: 'group-1',
        thesis: 'thesis',
        tags: ['tag'],
        twitterUrl: null,
        websiteUrl: null,
        telegramUrl: null,
        discordUrl: null,
        bscContractAddress: '0xbsc',
        ethereumContractAddress: null,
        investors: ['investor'],
        priority: 2,
        swapEnabled: true,
        archivedAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      asset: {
        id: 'asset-1',
        chainId: 'chain-1',
        symbol: 'TKN',
        name: 'Token',
        decimals: 18,
        contractAddress: '0xcontract',
        coingeckoId: 'coingecko-id',
        logoUrl: null,
        isStablecoin: false,
        isCashEquivalent: false,
        isVerified: true,
      },
      chainCode: 'bsc',
    };
    const quote = {
      priceUsd: '110',
      change24hPct: '10',
      change7dPct: '7',
      change30dPct: '30',
      change1yPct: '365',
      marketCapUsd: '1000000',
      changedAt: new Date('2026-01-03T00:00:00.000Z'),
      fetchedAt: new Date('2026-01-03T01:00:00.000Z'),
      source: 'coingecko',
    };
    const metrics = {
      change90dPct: '90',
      sparkline: [{ date: '2026-01-01', priceUsd: '1' }],
    };

    const result = toContract(row as never, quote as never, [], metrics);

    expect(result.priceUsd).toBe('110');
    expect(result.price24hAgoUsd).toBe('100.00000000');
    expect(result.change90dPct).toBe('90');
    expect(result.sparkline).toEqual(metrics.sparkline);
    expect(result.groupIds).toEqual(['group-1']);
    expect(result.priceUpdatedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(result.priceFetchedAt).toBe('2026-01-03T01:00:00.000Z');
    expect(result.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(result.updatedAt).toBe('2026-01-02T00:00:00.000Z');
  });

  it('does not derive previous price for a full drawdown and redacts icon data urls', () => {
    const row = {
      entry: {
        id: 'entry-1',
        groupId: null,
        thesis: null,
        tags: [],
        twitterUrl: null,
        websiteUrl: null,
        telegramUrl: null,
        discordUrl: null,
        bscContractAddress: null,
        ethereumContractAddress: null,
        investors: [],
        priority: 0,
        swapEnabled: false,
        archivedAt: new Date('2026-01-04T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      asset: {
        id: 'asset-1',
        chainId: 'chain-1',
        symbol: 'TKN',
        name: 'Token',
        decimals: 18,
        contractAddress: '0xcontract',
        coingeckoId: null,
        logoUrl: null,
        isStablecoin: false,
        isCashEquivalent: false,
        isVerified: false,
      },
      chainCode: 'bsc',
    };
    const result = toContract(
      row as never,
      {
        priceUsd: '1',
        change24hPct: '-100',
        changedAt: new Date(),
        fetchedAt: new Date(),
        source: 'manual',
      } as never,
      ['group-1'],
      { change90dPct: null, sparkline: [] },
    );

    expect(result.price24hAgoUsd).toBeNull();
    expect(result.groupIds).toEqual(['group-1']);
    expect(result.archivedAt).toBe('2026-01-04T00:00:00.000Z');
    const dataUrl = 'data:image/png;base64,abcdef';
    expect(iconForAudit(dataUrl)).toBe(`data:image;base64,${dataUrl.length} chars`);
    expect(iconForAudit('https://example.com/icon.png')).toBe('https://example.com/icon.png');
    expect(iconForAudit(null)).toBeNull();
    expect(iconForAudit(undefined)).toBeUndefined();
  });
});
