import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Asset } from '@nexter/db';
import { describe, expect, it } from 'vitest';
import { Decimal } from '../../shared/money/decimal';
import { assertAmount, assertBalanced, resolveUsd } from './ledger.postings';

function asset(overrides: Partial<Asset> = {}): Asset {
  return {
    id: randomUUID(),
    chainId: randomUUID(),
    symbol: 'TKN',
    name: 'Token',
    contractAddress: null,
    decimals: 18,
    coingeckoId: null,
    logoUrl: null,
    isStablecoin: false,
    isCashEquivalent: false,
    isVerified: true,
    sourceId: null,
    dataQuality: {},
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('assertBalanced', () => {
  it('accepts zero-sum postings per asset', () => {
    const assetId = randomUUID();

    expect(() =>
      assertBalanced([
        {
          accountId: randomUUID(),
          assetId,
          amount: new Decimal('1.5'),
          usdValue: new Decimal('10'),
        },
        {
          accountId: randomUUID(),
          assetId,
          amount: new Decimal('-1.5'),
          usdValue: new Decimal('-10'),
        },
      ]),
    ).not.toThrow();
  });

  it('rejects unbalanced postings for an asset', () => {
    expect(() =>
      assertBalanced([
        {
          accountId: randomUUID(),
          assetId: randomUUID(),
          amount: new Decimal('1'),
          usdValue: new Decimal('1'),
        },
      ]),
    ).toThrow('Unbalanced ledger postings');
  });

  it('rejects values beyond ledger scale and bounds', () => {
    const assetId = randomUUID();
    const draft = (amount: string, usdValue: string) => ({
      accountId: randomUUID(),
      assetId,
      amount: new Decimal(amount),
      usdValue: new Decimal(usdValue),
    });

    expect(() =>
      assertBalanced([draft('0.0000000000000000001', '0'), draft('-0.0000000000000000001', '0')]),
    ).toThrow(BadRequestException);
    expect(() => assertBalanced([draft('1', '0.000000001'), draft('-1', '-0.000000001')])).toThrow(
      BadRequestException,
    );
    expect(() => assertBalanced([draft('1e18', '0'), draft('-1e18', '0')])).toThrow(
      'Amount is too large',
    );
    expect(() => assertBalanced([draft('1', '1e16'), draft('-1', '-1e16')])).toThrow(
      'USD value is too large',
    );
  });
});

describe('assertAmount', () => {
  it('rejects amounts with more decimal places than the asset supports', () => {
    expect(() => assertAmount(asset({ decimals: 6 }), new Decimal('1.0000001'), 'amount')).toThrow(
      BadRequestException,
    );
    expect(() =>
      assertAmount(asset({ decimals: 6 }), new Decimal('1.000001'), 'amount'),
    ).not.toThrow();
  });
});

describe('resolveUsd', () => {
  it('derives USD from the cash amount for cash equivalents', () => {
    const usd = asset({ symbol: 'USDT', isCashEquivalent: true, decimals: 6 });

    expect(resolveUsd(usd, new Decimal('12.5'), undefined, 'usdValue').toFixed(8)).toBe(
      '12.50000000',
    );
    expect(() => resolveUsd(usd, new Decimal('12.5'), '12.6', 'usdValue')).toThrow(
      BadRequestException,
    );
  });

  it('requires an explicit positive USD value for non-cash assets', () => {
    const token = asset();

    expect(() => resolveUsd(token, new Decimal('2'), undefined, 'usdValue')).toThrow(
      BadRequestException,
    );
    expect(() => resolveUsd(token, new Decimal('2'), '0', 'usdValue')).toThrow(BadRequestException);
    expect(resolveUsd(token, new Decimal('2'), '5', 'usdValue').toFixed(8)).toBe('5.00000000');
  });
});
