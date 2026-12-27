import { describe, expect, it } from 'vitest';
import type { TradeGroupSummary } from '@nexter/contracts';
import { orderFilterOptions, orderSortOptions, sortClosedGroups } from './orders-page';

function group(overrides: Partial<TradeGroupSummary>): TradeGroupSummary {
  return {
    id: 'g',
    asset: {
      id: 'a',
      chainId: 'c',
      chainCode: 'bsc',
      symbol: 'TKN',
      name: 'Token',
      decimals: 18,
      contractAddress: null,
      coingeckoId: null,
      logoUrl: null,
      isStablecoin: false,
      isCashEquivalent: false,
      isVerified: true,
    },
    status: 'closed',
    openedAt: '2026-12-01T10:00:00.000Z',
    closedAt: '2026-12-02T10:00:00.000Z',
    buyUsd: '100.00000000',
    sellUsd: '110.00000000',
    realizedPnlUsd: '10.00000000',
    unrealizedPnlUsd: '0.00000000',
    totalPnlUsd: '10.00000000',
    priceUpdatedAt: null,
    priceFetchedAt: null,
    priceSource: null,
    gasUsd: '0.00000000',
    remainingAmount: '0.000000000000000000',
    initialAmount: '1.000000000000000000',
    costBasisUsd: '100.00000000',
    remainingCostBasisUsd: '0.00000000',
    returnPct: '10.0000',
    holdingDays: 1,
    source: 'manual',
    notes: null,
    stopLossPct: null,
    takeProfitPct: null,
    quality: {
      assetVerified: true,
      chainKnown: true,
      contractKnown: true,
      networkFeeIncluded: true,
      reconciled: true,
    },
    ...overrides,
  };
}

describe('orders filters and sorting', () => {
  it('uses only closed, losing and profitable filters in that order', () => {
    expect(orderFilterOptions.map((item) => item.value)).toEqual([
      'closed',
      'losing',
      'profitable',
    ]);
    expect(orderFilterOptions.map((item) => item.label)).toEqual([
      'Закрытые',
      'Убыточные',
      'Прибыльные',
    ]);
  });

  it('offers date, profit, invested and return sorting', () => {
    expect(orderSortOptions.map((item) => item.value)).toEqual([
      'date',
      'profit',
      'invested',
      'return',
    ]);
    expect(orderSortOptions.map((item) => item.label)).toEqual([
      'По дате',
      'По прибыли',
      'По инвестициям',
      'По доходности',
    ]);
  });

  it('sorts closed groups by each sort key descending', () => {
    const a = group({
      id: 'a',
      closedAt: '2026-12-03T10:00:00.000Z',
      totalPnlUsd: '-5.00000000',
      buyUsd: '200.00000000',
      returnPct: '-2.5000',
    });
    const b = group({
      id: 'b',
      closedAt: '2026-12-04T10:00:00.000Z',
      totalPnlUsd: '30.00000000',
      buyUsd: '100.00000000',
      returnPct: '30.0000',
    });
    const c = group({
      id: 'c',
      closedAt: '2026-12-01T10:00:00.000Z',
      totalPnlUsd: '10.00000000',
      buyUsd: '300.00000000',
      returnPct: null,
    });

    expect(sortClosedGroups([a, b, c], 'date').map((item) => item.id)).toEqual(['b', 'a', 'c']);
    expect(sortClosedGroups([a, b, c], 'profit').map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(sortClosedGroups([a, b, c], 'invested').map((item) => item.id)).toEqual(['c', 'a', 'b']);
    expect(sortClosedGroups([a, b, c], 'return').map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });
});
