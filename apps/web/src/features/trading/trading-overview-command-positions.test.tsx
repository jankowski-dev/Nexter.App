import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Asset, PortfolioTokenSummary } from '@nexter/contracts';
import type { RecentOperationRow } from './trading-overview-command-model';
import { CommandOperationsList, CommandPositionsCard } from './trading-overview-command-positions';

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
    expect(html).toContain('Убыточные');
    expect(html).toContain('Прибыльные');
    expect(html).not.toContain('href="/trading/journal"');
    expect(html).toContain('PL / шкала');
    expect(html).toContain('Кол-во');
    expect(html).toContain('testid="command-position-BASED"');
    expect(html).toContain('testid="command-position-POP"');
    expect(html).toContain('toc-pos-bar');
    expect(html).toContain('aria-label="Купить BASED"');
    expect(html).toContain('aria-label="Закрыть BASED"');
    expect(html).toContain('Купить');
    expect(html).toContain('Закрыть');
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

const operation = (overrides: Partial<RecentOperationRow> = {}): RecentOperationRow => ({
  id: 'tx-1',
  title: 'Пополнение USDT',
  subtitle: 'Tangem BSC',
  signedUsd: '1000.00',
  tone: 'positive',
  occurredAt: '2026-12-14T12:00:00.000Z',
  symbol: 'USDT',
  logoUrl: null,
  kind: 'deposit',
  ...overrides,
});

describe('CommandOperationsList', () => {
  it('renders recent operation rows with icon, subtitle, tone and date', () => {
    const html = renderToStaticMarkup(
      <CommandOperationsList
        rows={[
          operation(),
          operation({
            id: 'tx-2',
            title: 'Покупка POP',
            subtitle: 'Tangem BSC',
            signedUsd: '-729.60',
            tone: 'negative',
            occurredAt: '2026-12-12T10:00:00.000Z',
            kind: 'buy',
            symbol: 'POP',
          }),
        ]}
        loading={false}
        error={null}
        onRetry={() => undefined}
        onOpen={() => undefined}
      />,
    );

    expect(html).toContain('Пополнение USDT');
    expect(html).toContain('Tangem BSC');
    expect(html).toContain('Покупка POP');
    expect(html).toContain('toc-op-row');
    expect(html).toContain('toc-op-amount');
    expect(html).toContain('text-positive');
    expect(html).toContain('text-negative');
    expect(html).toContain('14.12.2026');
    expect(html).toContain('12.12.2026');
  });

  it('renders loading, error and empty states', () => {
    const loading = renderToStaticMarkup(
      <CommandOperationsList
        rows={[]}
        loading
        error={null}
        onRetry={() => undefined}
        onOpen={() => undefined}
      />,
    );
    expect(loading).toContain('Загружаю');

    const error = renderToStaticMarkup(
      <CommandOperationsList
        rows={[]}
        loading={false}
        error="Ошибка"
        onRetry={() => undefined}
        onOpen={() => undefined}
      />,
    );
    expect(error).toContain('Не удалось загрузить операции');
    expect(error).toContain('Повторить');

    const empty = renderToStaticMarkup(
      <CommandOperationsList
        rows={[]}
        loading={false}
        error={null}
        onRetry={() => undefined}
        onOpen={() => undefined}
      />,
    );
    expect(empty).toContain('Операций пока нет');
  });
});
