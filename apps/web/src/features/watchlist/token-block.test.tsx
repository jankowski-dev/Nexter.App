import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { WatchlistEntry } from '@nexter/contracts';
import { TokenBlock } from './token-block';

const entry = {
  id: 'entry-1',
  asset: {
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
  },
  groupId: null,
  groupIds: [],
  logoUrl: null,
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
  swapEnabled: true,
  archivedAt: null,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
  priceUsd: '2',
  price24hAgoUsd: null,
  change24hPct: '2.12',
  change7dPct: '7.22',
  change30dPct: '11.51',
  change90dPct: '72.02',
  change1yPct: '0.51',
  marketCapUsd: '1500000000',
  sparkline: [],
  priceUpdatedAt: null,
  priceFetchedAt: null,
  priceSource: null,
} as WatchlistEntry;

function render() {
  return renderToStaticMarkup(<TokenBlock entry={entry} onOpen={() => undefined} />);
}

describe('TokenBlock compact row', () => {
  it('does not repeat all-time P&L, loss, profit, PF or trade counts', () => {
    const html = render();

    expect(html).not.toContain('За всё время');
    expect(html).not.toContain('Убыток');
    expect(html).not.toContain('Прибыль');
    expect(html).not.toContain('Сделки');
    expect(html).not.toContain('data-testid="token-trades-win"');
  });

  it('keeps the period changes at the P&L typography', () => {
    const html = render();

    expect(html).toContain('text-[14px] font-semibold');
    expect(html).toContain('+7,22%');
  });
});
