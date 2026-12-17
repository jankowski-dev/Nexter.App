import { describe, expect, it } from 'vitest';
import type {
  BotPosition,
  BotSummary,
  PortfolioTokenSummary,
  Transaction,
} from '@nexter/contracts';
import type { Asset } from '@nexter/contracts';
import {
  buildCommandBotsSummary,
  buildCommandPortfolioSummary,
  buildRecentOperationRows,
  filterCommandSummaries,
  pickQuickTradeTargets,
} from './trading-overview-command-model';

const asset = (overrides: Partial<Asset> = {}): Asset =>
  ({
    id: 'asset-1',
    chainId: 'chain-1',
    chainCode: 'bsc',
    symbol: 'BASED',
    name: 'Based',
    decimals: 18,
    contractAddress: null,
    coingeckoId: null,
    logoUrl: null,
    isStablecoin: false,
    isCashEquivalent: false,
    isVerified: true,
    ...overrides,
  }) as Asset;

const summary = (overrides: Partial<PortfolioTokenSummary> = {}): PortfolioTokenSummary =>
  ({
    asset: asset(),
    investedUsd: '1000',
    currentValueUsd: '900',
    priceUsd: '2',
    change24hPct: '2.12',
    realizedPnlUsd: '20',
    unrealizedPnlUsd: '-100',
    positiveUnrealizedUsd: '20',
    negativeUnrealizedUsd: '120',
    totalPnlUsd: '-80',
    turnoverUsd: '2000',
    breakEvenPriceUsd: '1.8',
    openOrdersCount: 3,
    ordersCount: 4,
    positiveOrdersCount: 1,
    negativeOrdersCount: 3,
    remainingAmount: '450',
    ...overrides,
  }) as PortfolioTokenSummary;

describe('buildCommandPortfolioSummary', () => {
  it('computes invested, current value, P&L, capital, allocation and active orders', () => {
    const result = buildCommandPortfolioSummary({
      summaries: [
        summary(),
        summary({
          asset: asset({ id: 'asset-2', symbol: 'ZEC' }),
          investedUsd: '500',
          currentValueUsd: '600',
          positiveUnrealizedUsd: '100',
          negativeUnrealizedUsd: '0',
          totalPnlUsd: '100',
          openOrdersCount: 2,
        }),
      ],
      cashUsd: '300',
      depositsUsd: '2500',
      closedPnlTodayUsd: '-180',
    });

    expect(result.invested).toBe('1500.00');
    expect(result.currentValue).toBe('1500.00');
    expect(result.positive).toBe('120.00');
    expect(result.negative).toBe('120.00');
    expect(result.total).toBe('0.00');
    expect(result.daily).toBe('-180.00');
    expect(result.capital).toBe('1800.00');
    expect(result.cashUsd).toBe('300.00');
    expect(result.capitalDiff).toBe('-28.00');
    expect(result.activeOrdersCount).toBe(5);
    expect(result.activeTokenCount).toBe(2);
    expect(result.stablesShare).toBeCloseTo(16.667, 2);
    expect(result.positionsShare).toBeCloseTo(83.333, 2);
    expect(result.pnlPercent).toBe(0);
  });

  it('handles negative P&L and zero deposits safely', () => {
    const result = buildCommandPortfolioSummary({
      summaries: [
        summary({
          investedUsd: '1000',
          currentValueUsd: '500',
          positiveUnrealizedUsd: '0',
          negativeUnrealizedUsd: '500',
          totalPnlUsd: '-500',
          openOrdersCount: 0,
        }),
      ],
      cashUsd: '100',
      depositsUsd: '0',
      closedPnlTodayUsd: '0',
    });
    expect(result.total).toBe('-500.00');
    expect(result.capital).toBe('600.00');
    expect(result.capitalDiff).toBeNull();
    expect(result.pnlPercent).toBe(-50);
    expect(result.activeTokenCount).toBe(0);
    expect(result.positionsShare).toBeCloseTo(83.333, 2);
  });
});

describe('filterCommandSummaries', () => {
  const rows = [
    summary({ asset: asset({ id: 'a', symbol: 'POP' }), totalPnlUsd: '-10' }),
    summary({ asset: asset({ id: 'b', symbol: 'LINK' }), totalPnlUsd: '15' }),
    summary({ asset: asset({ id: 'c', symbol: 'USDT' }), totalPnlUsd: '0' }),
  ];

  it('returns all rows for all filter', () => {
    expect(filterCommandSummaries(rows, 'all').map((item) => item.asset.symbol)).toEqual([
      'POP',
      'LINK',
      'USDT',
    ]);
  });
  it('returns only losing and profitable rows', () => {
    expect(filterCommandSummaries(rows, 'losing').map((item) => item.asset.symbol)).toEqual([
      'POP',
    ]);
    expect(filterCommandSummaries(rows, 'profitable').map((item) => item.asset.symbol)).toEqual([
      'LINK',
    ]);
  });
});

describe('pickQuickTradeTargets', () => {
  const position = (symbol: string, priceUsd: string | null) => ({
    asset: asset({ id: `pos-${symbol}`, symbol }),
    amount: '1',
    priceUsd,
    change24hPct: null,
    change7dPct: null,
    change30dPct: null,
    change1yPct: null,
    priceUpdatedAt: null,
    priceFetchedAt: null,
    priceSource: null,
    valueUsd: '10',
    avgCostUsd: '1',
    costBasisUsd: '10',
    unrealizedPnlUsd: null,
    isCashEquivalent: false,
  });

  const group = (id: string, symbol: string, assetId = `pos-${symbol}`) =>
    ({
      id,
      asset: asset({ id: assetId, symbol }),
      status: 'open',
    }) as never;

  const marketEntry = (symbol: string, groupIds = ['default']) =>
    ({
      id: `entry-${symbol}`,
      asset: asset({ id: `watch-${symbol}`, symbol }),
      groupId: groupIds[0] ?? null,
      groupIds,
      priceUsd: '3.5',
    }) as never;

  it('uses the largest open holding and its first active order', () => {
    const result = pickQuickTradeTargets({
      summaries: [
        summary({
          asset: asset({ id: 'pos-SMALL', symbol: 'SMALL' }),
          currentValueUsd: '100',
          openOrdersCount: 1,
        }),
        summary({
          asset: asset({ id: 'pos-BIG', symbol: 'BIG' }),
          currentValueUsd: '900',
          openOrdersCount: 2,
        }),
      ],
      positions: [position('SMALL', '2'), position('BIG', '9.5')],
      activeGroups: [group('g-small', 'SMALL'), group('g-big-1', 'BIG'), group('g-big-2', 'BIG')],
      marketEntries: [marketEntry('WATCH')],
      defaultGroupId: 'default',
    });

    expect(result.buy).toEqual({
      asset: expect.objectContaining({ symbol: 'BIG' }),
      marketPriceUsd: '9.5',
    });
    expect(result.close?.group.id).toBe('g-big-1');
    expect(result.close?.marketPriceUsd).toBe('9.5');
  });

  it('falls back to the first default-group market token when there are no positions', () => {
    const result = pickQuickTradeTargets({
      summaries: [],
      positions: [],
      activeGroups: [group('g-watch', 'WATCH', 'watch-WATCH')],
      marketEntries: [marketEntry('OTHER', ['extra']), marketEntry('WATCH')],
      defaultGroupId: 'default',
    });

    expect(result.buy).toEqual({
      asset: expect.objectContaining({ symbol: 'WATCH' }),
      marketPriceUsd: '3.5',
    });
    expect(result.close?.group.id).toBe('g-watch');
    expect(result.close?.marketPriceUsd).toBe('3.5');
  });

  it('returns null targets when there are no positions, orders or market entries', () => {
    const result = pickQuickTradeTargets({
      summaries: [],
      positions: [],
      activeGroups: [],
      marketEntries: [],
      defaultGroupId: null,
    });
    expect(result).toEqual({ buy: null, close: null });
  });
});

const bot = (overrides: Partial<BotSummary> = {}): BotSummary =>
  ({
    id: 'bot-1',
    name: 'Momentum',
    description: '',
    icon: null,
    status: 'running',
    strategy: { key: 'momentum', name: 'Momentum', icon: 'trending', kind: 'builtin' },
    budgetUsd: '1000',
    cashUsd: '500',
    maxPositions: 5,
    positionSizePct: 20,
    feeBps: 25,
    slippageBps: 10,
    maxDailyLossPct: 10,
    cooldownMinutes: 15,
    origin: 'manual',
    aiCandidateId: null,
    evaluationTimeframe: null,
    startedAt: null,
    stoppedAt: null,
    tokens: [],
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
    stats: {
      budgetUsd: '1000',
      cashUsd: '500',
      positionsValueUsd: '500',
      equityUsd: '1000',
      realizedPnlUsd: '0',
      unrealizedPnlUsd: '0',
      totalPnlUsd: '0',
      grossProfitUsd: '0',
      grossLossUsd: '0',
      profitFactor: null,
      winRate: null,
      tradesCount: 0,
      buysCount: 0,
      wins: 0,
      losses: 0,
      openPositions: 1,
      maxDrawdownPct: null,
    },
    todayStats: { plUsd: '12.5', grossProfitUsd: '12.5', grossLossUsd: '0' },
    ...overrides,
  }) as BotSummary;

const position = (overrides: Partial<BotPosition> = {}): BotPosition =>
  ({
    asset: asset({ symbol: 'POP' }),
    amount: '100',
    avgCostUsd: '1',
    costBasisUsd: '100',
    currentPriceUsd: '1.2',
    valueUsd: '120',
    unrealizedPnlUsd: '20',
    openedAt: '2026-12-12T00:00:00.000Z',
    ...overrides,
  }) as BotPosition;

describe('buildCommandBotsSummary', () => {
  it('aggregates bots, open positions, free cash and today P&L', () => {
    const result = buildCommandBotsSummary(
      [
        bot(),
        bot({
          id: 'bot-2',
          name: 'DCA',
          status: 'stopped',
          cashUsd: '200',
          todayStats: { plUsd: '-2.5', grossProfitUsd: '0', grossLossUsd: '2.5' },
        }),
      ],
      [
        position(),
        position({
          asset: asset({ id: 'asset-2', symbol: 'ZEC' }),
          costBasisUsd: '200',
          valueUsd: '150',
          unrealizedPnlUsd: '-50',
        }),
      ],
    );
    expect(result.invested).toBe('300.00');
    expect(result.currentValue).toBe('270.00');
    expect(result.positive).toBe('20.00');
    expect(result.negative).toBe('50.00');
    expect(result.total).toBe('-30.00');
    expect(result.daily).toBe('10.00');
    expect(result.freeCash).toBe('700.00');
    expect(result.activeBots).toBe(1);
    expect(result.openPositions).toBe(2);
    expect(result.positionAssets.map((item) => item.symbol)).toEqual(['POP', 'ZEC']);
  });
});

describe('buildRecentOperationRows', () => {
  const usdt = asset({ id: 'usdt-id', symbol: 'USDT', name: 'Tether' });
  const pop = asset({ id: 'pop-id', symbol: 'POP', name: 'Popcat' });
  const assets = new Map([
    [usdt.id, usdt],
    [pop.id, pop],
  ]);
  const accounts = new Map([['acc-1', { id: 'acc-1', name: 'Tangem BSC' }]]);
  const transaction = (overrides: Partial<Transaction>): Transaction =>
    ({
      id: 'tx-1',
      type: 'deposit',
      subtype: 'deposit',
      source: 'manual',
      sourceId: null,
      tradeGroupId: null,
      occurredAt: '2026-12-14T12:00:00.000Z',
      notes: null,
      feesUsd: '0',
      postings: [
        { id: 'p1', accountId: 'acc-1', assetId: 'usdt-id', amount: '1000', usdValue: '1000' },
      ],
      ...overrides,
    }) as Transaction;

  it('formats deposit and buy rows with signed amounts', () => {
    const rows = buildRecentOperationRows(
      [
        transaction({}),
        transaction({
          id: 'tx-2',
          type: 'trade',
          subtype: 'buy',
          occurredAt: '2026-12-12T10:00:00.000Z',
          postings: [
            { id: 'p1', accountId: 'acc-1', assetId: 'pop-id', amount: '100', usdValue: '729.6' },
          ],
        }),
      ],
      assets,
      accounts as never,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      title: 'Пополнение USDT',
      subtitle: 'Tangem BSC',
      tone: 'positive',
      signedUsd: '1000.00',
    });
    expect(rows[1]).toMatchObject({
      title: 'Покупка POP',
      tone: 'negative',
      signedUsd: '-729.60',
    });
  });
});
