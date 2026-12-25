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

  it('renders the Signal token table row with period changes and market cap', () => {
    const html = render();

    expect(html).toContain('ui2-token-row st-token-row');
    expect(html).toContain('st-token-metric');
    expect(html).toContain('+7,22%');
    expect(html).toContain('+11,51%');
    expect(html).toContain('+72,02%');
    expect(html).toContain('+0,51%');
    expect(html).toContain('BSC');
    expect(html).not.toContain('WeeklyPriceChart');
  });

  it('renders the blue buy action with an accessible name when buying is allowed', () => {
    const html = renderToStaticMarkup(
      <TokenBlock entry={entry} onOpen={() => undefined} onBuy={() => undefined} />,
    );

    expect(html).toContain('st-token-buy');
    expect(html).toContain('aria-label="Купить BASED"');
    expect(html).toContain('>Купить</button>');
  });
});
