import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReportAsset, WatchlistEntry } from '@nexter/contracts';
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

const tradeStats = {
  asset: entry.asset,
  realizedPnlUsd: '-532.98',
  grossProfitUsd: '10.37',
  grossLossUsd: '543.35',
  profitFactor: '0.0191',
  winningTrades: 2,
  losingTrades: 3,
  proceedsUsd: '100',
  costBasisUsd: '90',
  consumptionsCount: 5,
  tradesCount: 5,
  lastDisposalAt: '2026-12-12T00:00:00.000Z',
} as ReportAsset;

function render(stats: ReportAsset | null = tradeStats) {
  return renderToStaticMarkup(
    <TokenBlock entry={entry} onOpen={() => undefined} tradeStats={stats} />,
  );
}

describe('TokenBlock all-time trading stats', () => {
  it('renders loss, profit, PF and split trade counts', () => {
    const html = render();

    expect(html).toContain('Убыток');
    expect(html).toContain('Прибыль');
    expect(html).toContain('PF');
    expect(html).toContain('Сделки');
    expect(html.match(/За всё время/g)).toHaveLength(1);
    expect(html).toContain('543,35');
    expect(html).toContain('10,37');
    expect(html).toContain('0,02');
    expect(html).toContain('data-testid="token-trades-win"');
    expect(html).toContain('data-testid="token-trades-loss"');
    expect(html).toContain('>2<');
    expect(html).toContain('>3<');
  });

  it('uses the same typography for period changes as the P&L value', () => {
    const html = render();

    expect(html).toContain('text-[14px] font-semibold');
  });

  it('renders dashes when all-time stats are missing', () => {
    const html = render(null);

    expect(html).toContain('Убыток');
    expect(html.match(/—/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
