import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Account, Asset, Posting } from '@nexter/contracts';
import { PostingRail } from './posting-rail';

const accounts = new Map<string, Account>([
  ['account-a', { id: 'account-a', name: 'Tangem BSC', type: 'wallet' } as unknown as Account],
  ['account-b', { id: 'account-b', name: 'External BSC', type: 'external' } as unknown as Account],
]);
const assets = new Map<string, Asset>([
  ['asset-a', { id: 'asset-a', symbol: 'BASED', name: 'Based' } as unknown as Asset],
  ['asset-b', { id: 'asset-b', symbol: 'USDT', name: 'Tether' } as unknown as Asset],
  ['asset-zero', { id: 'asset-zero', symbol: 'ZERO', name: 'Zero' } as unknown as Asset],
]);
const postings: Posting[] = [
  {
    id: 'posting-a',
    accountId: 'account-a',
    assetId: 'asset-a',
    amount: '10',
    usdValue: '20',
  },
  {
    id: 'posting-b',
    accountId: 'account-b',
    assetId: 'asset-b',
    amount: '-5',
    usdValue: '5',
  },
  {
    id: 'posting-zero',
    accountId: 'account-a',
    assetId: 'asset-zero',
    amount: '0',
    usdValue: '0',
  },
];

describe('PostingRail', () => {
  it('renders signed posting dots with accessible details', () => {
    const html = renderToStaticMarkup(
      <PostingRail postings={postings} accounts={accounts} assets={assets} />,
    );

    expect(html).toContain('Tangem BSC');
    expect(html).toContain('External BSC');
    expect(html).toContain('BASED');
    expect(html).toContain('USDT');
    expect(html).toContain('+10');
    expect(html).toContain('-5');
    expect(html).toContain('bg-positive');
    expect(html).toContain('bg-negative');
    expect(html).toContain('aria-label="Tangem BSC, BASED, +10 BASED');
    expect(html).toContain('aria-label="External BSC, USDT, -5 USDT');
    expect(html).toContain('Наведите на точку');
  });

  it('drops zero-amount postings', () => {
    const html = renderToStaticMarkup(
      <PostingRail postings={postings} accounts={accounts} assets={assets} />,
    );

    expect(html).not.toContain('ZERO');
  });
});
