import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReportAsset, WatchlistEntry } from '@nexter/contracts';
import { TokenChainIcons, TokenMetricsRow, TokenTradeStats } from './token-drawer';

const entry = {
  id: 'entry-1',
  asset: {
    id: 'asset-1',
    chainId: 'chain-1',
    chainCode: 'bsc',
    symbol: 'BASED',
    name: 'Based',
    decimals: 18,
    contractAddress: '0x1111111111111111111111111111111111111111',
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
  bscContractAddress: '0x1111111111111111111111111111111111111111',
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

const stats = {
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

describe('TokenMetricsRow', () => {
  it('renders all nine metrics in one compact row', () => {
    const html = renderToStaticMarkup(
      <TokenMetricsRow entry={entry} volume="42000000" liquidity="9000000" />,
    );

    for (const label of ['24ч', '7д', '30д', '3м', '1г', 'Кап.', 'Объём 24ч', 'Ликвидность']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('Курс');
    expect(html.match(/grid-cols-8/g)).toHaveLength(1);
  });
});

describe('TokenTradeStats', () => {
  it('renders five small all-time stats and split trade counts', () => {
    const html = renderToStaticMarkup(<TokenTradeStats stats={stats} />);

    for (const label of ['PL за всё время', 'Общий убыток', 'Общая прибыль', 'PF', 'Сделки']) {
      expect(html).toContain(label);
    }
    expect(html).toContain('data-testid="token-trade-win"');
    expect(html).toContain('data-testid="token-trade-loss"');
    expect(html).not.toContain('Купить');
    expect(html).toContain('grid-cols-5');
    expect(html).not.toContain('w-[128px]');
  });
});

describe('TokenChainIcons', () => {
  it('shows only the chains with known contracts', () => {
    const bscOnly = renderToStaticMarkup(
      <TokenChainIcons bscAddress={entry.bscContractAddress} ethereumAddress={null} />,
    );
    expect(bscOnly).toContain('aria-label="BNB Smart Chain"');
    expect(bscOnly).not.toContain('aria-label="Ethereum"');

    const both = renderToStaticMarkup(
      <TokenChainIcons
        bscAddress={entry.bscContractAddress}
        ethereumAddress="0x2222222222222222222222222222222222222222"
      />,
    );
    expect(both).toContain('aria-label="BNB Smart Chain"');
    expect(both).toContain('aria-label="Ethereum"');

    const platforms = renderToStaticMarkup(
      <TokenChainIcons
        bscAddress={null}
        ethereumAddress={null}
        platforms={{
          tron: '0x3333333333333333333333333333333333333333',
          monad: '0x4444444444444444444444444444444444444444',
        }}
      />,
    );
    expect(platforms).toContain('aria-label="Tron"');
    expect(platforms).toContain('aria-label="Monad"');
  });
});
