import { randomUUID } from 'node:crypto';
import type { Asset, TradeGroupSummary } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import { aggregateTokenSummaries, splitTokenSummaries } from './token-summaries';

function asset(symbol: string): Asset {
  return {
    id: randomUUID(),
    chainId: randomUUID(),
    chainCode: 'bsc',
    symbol,
    name: symbol,
    decimals: 18,
    contractAddress: null,
    coingeckoId: null,
    logoUrl: null,
    isStablecoin: false,
    isCashEquivalent: false,
    isVerified: true,
  };
}

function group(token: Asset, overrides: Partial<TradeGroupSummary> = {}): TradeGroupSummary {
  return {
    id: randomUUID(),
    asset: token,
    status: 'open',
    openedAt: '2026-01-01T00:00:00.000Z',
    closedAt: null,
    buyUsd: '0',
    sellUsd: '0',
    realizedPnlUsd: '0',
    unrealizedPnlUsd: null,
    totalPnlUsd: null,
    priceUpdatedAt: null,
    priceFetchedAt: null,
    priceSource: null,
    gasUsd: '0',
    remainingAmount: '0',
    initialAmount: '0',
    costBasisUsd: '0',
    remainingCostBasisUsd: '0',
    returnPct: null,
    holdingDays: 0,
    source: 'manual',
    notes: null,
    stopLossPct: null,
    takeProfitPct: null,
    quality: {
      assetVerified: true,
      chainKnown: true,
      contractKnown: false,
      networkFeeIncluded: false,
      reconciled: false,
    },
    ...overrides,
  };
}

describe('aggregateTokenSummaries', () => {
  it('consolidates open, partial, closed, and missing-quote orders per token', () => {
    const alpha = asset('ALPHA');
    const beta = asset('BETA');
    const gamma = asset('GAMMA');

    const rows = aggregateTokenSummaries([
      group(alpha, {
        status: 'closed',
        buyUsd: '500',
        sellUsd: '800',
        realizedPnlUsd: '300',
        remainingAmount: '0',
        remainingCostBasisUsd: '0',
      }),
      group(alpha, {
        status: 'open',
        buyUsd: '1000',
        sellUsd: '0',
        realizedPnlUsd: '0',
        unrealizedPnlUsd: '150',
        remainingAmount: '10',
        remainingCostBasisUsd: '900',
      }),
      group(alpha, {
        status: 'partial',
        buyUsd: '2000',
        sellUsd: '500',
        realizedPnlUsd: '100',
        unrealizedPnlUsd: '-80',
        remainingAmount: '20',
        remainingCostBasisUsd: '1200',
      }),
      group(beta, {
        status: 'closed',
        buyUsd: '500',
        sellUsd: '600',
        realizedPnlUsd: '100',
      }),
      group(gamma, {
        status: 'partial',
        buyUsd: '60',
        sellUsd: '10',
        realizedPnlUsd: '10',
        unrealizedPnlUsd: null,
        remainingAmount: '5',
        remainingCostBasisUsd: '50',
      }),
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      asset: alpha,
      investedUsd: '2100.00000000',
      currentValueUsd: '2170.00000000',
      realizedPnlUsd: '100.00000000',
      unrealizedPnlUsd: '70.00000000',
      positiveUnrealizedUsd: '150.00000000',
      negativeUnrealizedUsd: '80.00000000',
      totalPnlUsd: '170.00000000',
      turnoverUsd: '3500.00000000',
      breakEvenPriceUsd: '70.000000000000000000',
      openOrdersCount: 2,
      ordersCount: 2,
      positiveOrdersCount: 1,
      negativeOrdersCount: 1,
      remainingAmount: '30.000000000000000000',
    });

    expect(rows[1]).toMatchObject({
      asset: gamma,
      investedUsd: '50.00000000',
      currentValueUsd: '50.00000000',
      realizedPnlUsd: '10.00000000',
      unrealizedPnlUsd: null,
      positiveUnrealizedUsd: '0.00000000',
      negativeUnrealizedUsd: '0.00000000',
      totalPnlUsd: '10.00000000',
      turnoverUsd: '70.00000000',
      breakEvenPriceUsd: '10.000000000000000000',
      openOrdersCount: 1,
      ordersCount: 1,
    });
  });

  it('splits forgotten groups into a separate hidden summary', () => {
    const pop = asset('POP');
    const link = asset('LINK');

    const { active, hidden } = splitTokenSummaries([
      group(pop, {
        status: 'open',
        hiddenAt: '2026-12-19T00:00:00.000Z',
        unrealizedPnlUsd: '-90',
        remainingAmount: '100',
        remainingCostBasisUsd: '90',
        buyUsd: '90',
      }),
      group(link, {
        status: 'open',
        unrealizedPnlUsd: '10',
        remainingAmount: '5',
        remainingCostBasisUsd: '40',
        buyUsd: '40',
      }),
      group(link, {
        status: 'open',
        hiddenAt: '2026-12-19T00:00:00.000Z',
        unrealizedPnlUsd: '2',
        remainingAmount: '1',
        remainingCostBasisUsd: '3',
        buyUsd: '3',
      }),
    ]);

    expect(active).toHaveLength(1);
    expect(active[0]).toMatchObject({
      asset: link,
      investedUsd: '40.00000000',
      unrealizedPnlUsd: '10.00000000',
      openOrdersCount: 1,
    });
    expect(hidden.map((row) => row.asset.symbol).sort()).toEqual(['LINK', 'POP']);
    expect(hidden.find((row) => row.asset.symbol === 'POP')).toMatchObject({
      investedUsd: '90.00000000',
      openOrdersCount: 1,
    });
    expect(
      aggregateTokenSummaries([
        group(pop, {
          hiddenAt: '2026-12-19T00:00:00.000Z',
          remainingAmount: '1',
          remainingCostBasisUsd: '1',
        }),
      ]),
    ).toEqual([]);
  });
});
