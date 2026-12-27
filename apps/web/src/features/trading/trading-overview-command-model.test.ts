import { describe, expect, it } from 'vitest';
import type { Asset, Transaction } from '@nexter/contracts';
import { buildRecentOperationRows } from './trading-overview-command-model';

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
