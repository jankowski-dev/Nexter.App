import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PortfolioTokenSummary, WatchlistEntry } from '@nexter/contracts';
import {
  MarketTokenRow,
  TradingPnlCard,
  handleMarketRowKeyDown,
  marketTodayRows,
} from './trading-overview-cards';

const summary = {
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
} as PortfolioTokenSummary;

const entry = {
  id: 'entry-1',
  asset: summary.asset,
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

describe('TradingPnlCard', () => {
  it('shows PL today and keeps capital with its deposit percentage', () => {
    const html = renderToStaticMarkup(
      <TradingPnlCard
        summaries={[summary]}
        cashUsd="300"
        depositsUsd="2500"
        closedPnlTodayUsd="-180"
      />,
    );

    expect(html).toContain('PL за сегодня');
    expect(html).toContain('Закрытые сделки за сегодня');
    expect(html).toContain('data-testid="pl-today-manual"');
    expect(html).toContain('−180,00');
    expect(html).toContain('Капитал');
    expect(html).toContain('% к пополнению');
    expect(html).not.toContain('Активных ордеров');
    expect(html).toContain('min-h-[340px]');
    expect(html.match(/data-metric-block/g)).toHaveLength(6);
    expect(html).toContain('bg-zinc-50');
    expect(html).toContain('rounded-xl');
    expect(html).toContain('text-right');
    for (const icon of ['calculator', 'dollar', 'coins', 'coin-stacks', 'wallet', 'line-chart']) {
      expect(html).toContain(`data-icon="${icon}"`);
    }
  });
});

describe('MarketTokenRow keyboard handling', () => {
  it('does not open the token modal when Enter is pressed on the nested Buy button', () => {
    const buyTarget = {};
    const open = vi.fn();
    const preventDefault = vi.fn();
    handleMarketRowKeyDown(
      { key: 'Enter', target: buyTarget, currentTarget: {}, preventDefault },
      open,
    );
    expect(open).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('opens the token modal when Enter is pressed on the row itself', () => {
    const row = {};
    const open = vi.fn();
    const preventDefault = vi.fn();
    handleMarketRowKeyDown({ key: 'Enter', target: row, currentTarget: row, preventDefault }, open);
    expect(open).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalledOnce();
  });
});

describe('MarketTokenRow', () => {
  it('renders no inline Buy, centers change and right-aligns price', () => {
    const html = renderToStaticMarkup(<MarketTokenRow entry={entry} onOpen={() => undefined} />);

    expect(html).not.toContain('Купить');
    expect(html).toContain('text-center');
    expect(html).toContain('text-right');
  });
});

function mover(id: string, change24hPct: string | null, groupIds: string[] = ['default']) {
  return {
    ...entry,
    id,
    groupId: groupIds[0] ?? null,
    groupIds,
    change24hPct,
  } as WatchlistEntry;
}

describe('marketTodayRows', () => {
  it('keeps top 7 gainers even when some of them are falling', () => {
    const items = [
      mover('a', '12.5'),
      mover('b', '4'),
      mover('c', '-1'),
      mover('d', '-3'),
      mover('e', '8'),
      mover('f', '-5'),
      mover('g', '1'),
      mover('h', '-7'),
      mover('i', '20'),
      mover('j', null),
      mover('other', '50', ['other']),
    ];
    expect(marketTodayRows(items, 'gainers', 'default').map((item) => item.id)).toEqual([
      'i',
      'a',
      'e',
      'b',
      'g',
      'c',
      'd',
    ]);
  });

  it('keeps bottom 7 losers even when all tokens are rising', () => {
    const items = [
      mover('a', '12.5'),
      mover('b', '4'),
      mover('c', '1.2'),
      mover('d', '0.4'),
      mover('e', '8'),
      mover('f', '6'),
      mover('g', '2'),
      mover('h', '9'),
    ];
    expect(marketTodayRows(items, 'losers', 'default').map((item) => item.id)).toEqual([
      'd',
      'c',
      'g',
      'b',
      'f',
      'e',
      'h',
    ]);
  });

  it('filters by the default group and ignores tokens without 24h change', () => {
    const items = [
      mover('a', '5', ['default', 'extra']),
      mover('b', '-5', ['extra']),
      mover('c', null),
    ];
    expect(marketTodayRows(items, 'gainers', 'default').map((item) => item.id)).toEqual(['a']);
    expect(marketTodayRows(items, 'gainers', null)).toEqual([]);
  });
});
