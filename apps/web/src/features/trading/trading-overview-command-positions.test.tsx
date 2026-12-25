import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Asset, PortfolioTokenSummary } from '@nexter/contracts';
import { CommandPositionsCard } from './trading-overview-command-positions';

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

function renderWithQuery(node: React.ReactNode): string {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe('CommandPositionsCard', () => {
  it('renders the concept A header, filters, table headings, token rows and actions', () => {
    const html = renderWithQuery(
      <CommandPositionsCard
        summaries={[
          summary(),
          summary({
            asset: asset({ id: 'asset-2', symbol: 'POP', name: 'Popcat' }),
            totalPnlUsd: '25',
            positiveUnrealizedUsd: '25',
            negativeUnrealizedUsd: '0',
            openOrdersCount: 2,
            remainingAmount: '100',
          }),
        ]}
        logoByAsset={new Map()}
        marketPriceByAsset={new Map([['asset-1', '2']])}
        onBuy={() => undefined}
        onOpenOrder={() => undefined}
        onSellOrders={() => undefined}
      />,
    );

    expect(html).toContain('Позиции и ордера');
    expect(html).toContain('5 открытых ордеров');
    expect(html).toContain('2 токена');
    expect(html).toContain('Фильтр позиций');
    expect(html).toContain('Все');
    expect(html).not.toContain('Активные');
    expect(html).toContain('Убыточные');
    expect(html).toContain('Прибыльные');
    expect(html).not.toContain('href="/trading/journal"');
    expect(html).not.toContain('PL / шкала');
    expect(html).not.toContain('>Токен<');
    expect(html).toContain('Актив');
    expect(html).toContain('Количество');
    expect(html).toContain('Средняя');
    expect(html).toContain('Текущая');
    expect(html).toContain('Стоимость');
    expect(html).toContain('Доля');
    expect(html).toContain('st-share-track');
    expect(html).toContain('command-position-BASED');
    expect(html).toContain('command-position-POP');
    expect(html).not.toContain('toc-pos-bar');
    expect(html).toContain('aria-label="Купить BASED"');
    expect(html).toContain('aria-label="Закрыть BASED"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-label="Забыть позицию BASED"');
    expect(html).toContain('Забыть');
    expect(html).toContain('Купить');
    expect(html).toContain('Закрыть');
  });

  it('includes forgotten summaries in the default All tab and counts them', () => {
    const html = renderWithQuery(
      <CommandPositionsCard
        summaries={[summary()]}
        hiddenSummaries={[
          summary({
            asset: asset({ id: 'asset-pop', symbol: 'POP', name: 'Popcat' }),
            openOrdersCount: 1,
          }),
        ]}
        onBuy={() => undefined}
        onOpenOrder={() => undefined}
        onSellOrders={() => undefined}
      />,
    );
    expect(html).toContain('command-position-BASED');
    expect(html).toContain('command-position-POP');
    expect(html).toContain('data-hidden="true"');
    expect(html).toContain('is-hidden');
    expect(html).toContain('Забытых: 1');
    expect(html).toContain('3 открытых ордера');
  });

  it('keeps forgotten-only positions reachable in the default All tab', () => {
    const html = renderWithQuery(
      <CommandPositionsCard
        summaries={[]}
        hiddenSummaries={[
          summary({
            asset: asset({ id: 'asset-pop', symbol: 'POP', name: 'Popcat' }),
            openOrdersCount: 1,
          }),
        ]}
        onBuy={() => undefined}
        onOpenOrder={() => undefined}
        onSellOrders={() => undefined}
      />,
    );
    expect(html).toContain('command-position-POP');
    expect(html).toContain('data-hidden="true"');
    expect(html).toContain('Забытых: 1');
    expect(html).toContain('aria-checked="true"');
  });

  it('renders an empty state when there are no open positions', () => {
    const html = renderWithQuery(
      <CommandPositionsCard
        summaries={[]}
        onBuy={() => undefined}
        onOpenOrder={() => undefined}
        onSellOrders={() => undefined}
      />,
    );
    expect(html).toContain('Открытых позиций нет');
    expect(html).not.toContain('toc-pos-group');
  });
});
