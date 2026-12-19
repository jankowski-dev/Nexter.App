import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type {
  BotPosition,
  BotSummary,
  PortfolioTokenSummary,
  WatchlistEntry,
  Asset,
} from '@nexter/contracts';
import {
  buildCommandBotsSummary,
  buildCommandPortfolioSummary,
} from './trading-overview-command-model';
import {
  CommandBotsCard,
  CommandMarketCard,
  CommandMarketRow,
  CommandTradingCard,
  MarketChangeScale,
} from './trading-overview-command-cards';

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

const summary = (overrides: Partial<PortfolioTokenSummary> = {}): PortfolioTokenSummary =>
  ({
    asset: asset(),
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
    ...overrides,
  }) as PortfolioTokenSummary;

const portfolioSummary = () =>
  buildCommandPortfolioSummary({
    summaries: [
      summary(),
      summary({
        asset: asset({ id: 'asset-2', symbol: 'ZEC', name: 'Zcash' }),
        investedUsd: '500',
        currentValueUsd: '600',
        positiveUnrealizedUsd: '100',
        negativeUnrealizedUsd: '0',
        totalPnlUsd: '100',
        openOrdersCount: 2,
      }),
    ],
    cashUsd: '300',
    depositsUsd: '2500',
    closedPnlTodayUsd: '-180',
  });

const bot = (overrides: Partial<BotSummary> = {}): BotSummary =>
  ({
    id: 'bot-1',
    name: 'Momentum',
    description: '',
    icon: null,
    status: 'running',
    strategy: {
      key: 'momentum_breakout',
      name: 'Momentum Breakout',
      icon: 'trending',
      kind: 'system',
    },
    budgetUsd: '1000',
    cashUsd: '500',
    maxPositions: 5,
    positionSizePct: 20,
    feeBps: 25,
    slippageBps: 10,
    maxDailyLossPct: 10,
    cooldownMinutes: 15,
    origin: 'manual',
    aiCandidateId: null,
    evaluationTimeframe: null,
    startedAt: null,
    stoppedAt: null,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
    stats: {
      budgetUsd: '1000',
      cashUsd: '500',
      positionsValueUsd: '500',
      equityUsd: '1000',
      realizedPnlUsd: '0',
      unrealizedPnlUsd: '0',
      totalPnlUsd: '0',
      grossProfitUsd: '0',
      grossLossUsd: '0',
      profitFactor: null,
      winRate: null,
      tradesCount: 0,
      buysCount: 0,
      wins: 0,
      losses: 0,
      openPositions: 1,
      maxDrawdownPct: null,
    },
    todayStats: { plUsd: '12.5', grossProfitUsd: '12.5', grossLossUsd: '0' },
    ...overrides,
  }) as BotSummary;

const botPosition = (overrides: Partial<BotPosition> = {}): BotPosition =>
  ({
    asset: asset({ symbol: 'POP', name: 'Popcat' }),
    amount: '100',
    avgCostUsd: '1',
    costBasisUsd: '100',
    currentPriceUsd: '1.2',
    valueUsd: '120',
    unrealizedPnlUsd: '20',
    openedAt: '2026-12-12T00:00:00.000Z',
    ...overrides,
  }) as BotPosition;

const botsSummary = () =>
  buildCommandBotsSummary(
    [bot(), bot({ id: 'bot-2', name: 'DCA', status: 'stopped' })],
    [botPosition()],
  );

const entry = (overrides: Partial<WatchlistEntry> = {}): WatchlistEntry =>
  ({
    id: 'entry-1',
    asset: asset(),
    groupId: 'default',
    groupIds: ['default'],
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
    sparkline: [
      { date: '2026-12-01', priceUsd: '1.9' },
      { date: '2026-12-08', priceUsd: '2.05' },
      { date: '2026-12-15', priceUsd: '2' },
    ],
    priceUpdatedAt: null,
    priceFetchedAt: null,
    priceSource: null,
    ...overrides,
  }) as WatchlistEntry;
describe('CommandTradingCard', () => {
  it('renders the hybrid manual card with inline P&L pill, metric strip and capital footer', () => {
    const html = renderToStaticMarkup(<CommandTradingCard summary={portfolioSummary()} />);

    expect(html).toContain('toc-summary-card--manual');
    expect(html).toContain('ui2-panel-header');
    expect(html).toContain('Ручная торговля');
    expect(html).toContain('PL ручной торговли');
    expect(html).toContain('toc-pl-pill');
    expect(html).toContain('PL за сегодня');
    expect(html).toContain('data-testid="pl-today-manual"');
    expect(html).toContain('toc-stat-strip--3');
    expect(html).toContain('Капитал');
    expect(html).toContain('% к пополнению');
    expect(html).toContain('Пополнено');
    expect(html).not.toContain('toc-alloc-inline');
    expect(html).toContain('Ордера');
    expect(html).not.toContain('К позициям');
    expect(html.match(/data-metric-block/g)).toHaveLength(6);
    expect(html).toContain('BASED');
    expect(html).toContain('ZEC');
    expect(html).toContain('toc-icon-tile--primary');
  });
});

describe('CommandBotsCard', () => {
  it('renders the simplified robots card with budget bar, four-metric strip and footer facts', () => {
    const html = renderToStaticMarkup(<CommandBotsCard summary={botsSummary()} />);

    expect(html).toContain('toc-summary-card--bots');
    expect(html).toContain('Автоматическая торговля');
    expect(html).toContain('data-testid="pl-today-bots"');
    expect(html).toContain('PL всего');
    expect(html).toContain('PF');
    expect(html).toContain('В позициях из бюджета');
    expect(html).toContain('toc-budget-track');
    expect(html).toContain('toc-stat-strip--4');
    expect(html).toContain('Роботов в работе');
    expect(html).toContain('2 робота');
    expect(html).not.toContain('Momentum Breakout');
    expect(html).not.toContain('toc-bot-row');
    const [stripPart, factsPart] = html.split('toc-inline-facts');
    expect(stripPart!.match(/data-metric-block/g)).toHaveLength(4);
    expect(factsPart!.match(/data-metric-block/g)).toHaveLength(2);
  });

  it('formats profit factor with Russian decimals and tone states', () => {
    const positive = renderToStaticMarkup(
      <CommandBotsCard summary={{ ...botsSummary(), profitFactor: '1.42' }} />,
    );
    expect(positive).toContain('toc-pl-pill--positive');
    expect(positive).toContain('1,42');
    expect(positive).not.toContain('PF 1.42');

    const negative = renderToStaticMarkup(
      <CommandBotsCard summary={{ ...botsSummary(), profitFactor: '0.80' }} />,
    );
    expect(negative).toContain('toc-pl-pill--negative');
    expect(negative).toContain('0,80');

    const neutral = renderToStaticMarkup(<CommandBotsCard summary={botsSummary()} />);
    expect(neutral).not.toContain('toc-pl-pill--positive');
    expect(neutral).not.toContain('toc-pl-pill--negative');
  });
});

describe('MarketChangeScale', () => {
  it('renders a 24h scale matching the displayed percentage direction and empty state', () => {
    const positive = renderToStaticMarkup(<MarketChangeScale value="6.71" />);
    expect(positive).toContain('data-testid="market-change-scale"');
    expect(positive).toContain('toc-market-scale-fill--profit');
    expect(positive).toContain('width:33.55%');
    expect(positive).toContain('+6,71%');
    expect(positive).not.toContain('toc-market-scale-fill--loss" style="width:1');

    const negative = renderToStaticMarkup(<MarketChangeScale value="-12" />);
    expect(negative).toContain('toc-market-scale-fill--loss');
    expect(negative).toContain('width:50%');
    expect(negative).toContain('Изменение за 24 часа: -12,00%');

    const empty = renderToStaticMarkup(<MarketChangeScale value={null} />);
    expect(empty).toContain('Изменение за 24 часа: нет данных');
    expect(empty).not.toContain('width:1');
  });
});

describe('CommandMarketRow', () => {
  it('renders 24h change scale, separate buy button and opens the token separately', () => {
    const html = renderToStaticMarkup(
      <CommandMarketRow entry={entry()} onOpen={() => undefined} onBuy={() => undefined} />,
    );

    expect(html).toContain('BASED');
    expect(html).toContain('data-testid="market-change-scale"');
    expect(html).toContain('aria-label="Купить BASED на рынке"');
    expect(html).toContain('toc-market-row');
  });
});

describe('CommandMarketCard', () => {
  it('shows loading, error and empty states instead of rows', () => {
    const loading = renderToStaticMarkup(
      <CommandMarketCard
        entries={[]}
        defaultGroupId="default"
        isLoading
        onOpen={() => undefined}
        onBuy={() => undefined}
      />,
    );
    expect(loading).toContain('Загружаю');
    expect(loading).not.toContain('toc-market-row');

    const error = renderToStaticMarkup(
      <CommandMarketCard
        entries={[]}
        defaultGroupId="default"
        isLoading={false}
        isError
        onRetry={() => undefined}
        onOpen={() => undefined}
        onBuy={() => undefined}
      />,
    );
    expect(error).toContain('Не удалось загрузить рынок');
    expect(error).toContain('Повторить');

    const empty = renderToStaticMarkup(
      <CommandMarketCard
        entries={[]}
        defaultGroupId="default"
        isLoading={false}
        onOpen={() => undefined}
        onBuy={() => undefined}
      />,
    );
    expect(empty).toContain('Нет данных');
  });

  it('renders top gainers from the default group', () => {
    const html = renderToStaticMarkup(
      <CommandMarketCard
        entries={[
          entry(),
          entry({
            id: 'entry-2',
            asset: asset({ id: 'asset-2', symbol: 'POP', name: 'Popcat' }),
            change24hPct: '12.4',
            priceUsd: '0.01',
          }),
        ]}
        defaultGroupId="default"
        isLoading={false}
        onOpen={() => undefined}
        onBuy={() => undefined}
      />,
    );
    expect(html.match(/toc-market-row/g)).toHaveLength(2);
    expect(html.indexOf('POP')).toBeLessThan(html.indexOf('BASED'));
    expect(html).toContain('Топ-6 из Избранного');
    expect(html).toContain('Все токены');
  });
});
