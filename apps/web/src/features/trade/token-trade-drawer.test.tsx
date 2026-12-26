import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Asset } from '@nexter/contracts';

vi.mock('@/lib/wallet-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/wallet-context')>();
  return {
    ...actual,
    useWallet: () => ({
      address: '0x1111111111111111111111111111111111111111',
      chainId: 56,
      connecting: false,
      restoring: false,
      connected: true,
      error: null,
      projectId: '11111111111111111111111111111111',
      chain: 'bsc',
      selectChain: vi.fn(),
      connect: vi.fn(async () => undefined),
      disconnect: vi.fn(async () => undefined),
      clearError: vi.fn(),
      sendTransaction: vi.fn(async () => '0xhash'),
      waitForReceipt: vi.fn(async () => undefined),
    }),
  };
});

vi.mock('@/lib/confirm', () => ({
  useConfirm: () => vi.fn(async () => true),
}));

vi.mock('../settings/use-settings', () => ({
  useRuntimeSettings: () => ({ tradeDefaultBuyAmountUsd: '100.00' }),
}));

vi.mock('@/components/ui/drawer', async () => {
  const React = await import('react');
  return {
    Drawer: (props: Record<string, unknown>) =>
      React.createElement(
        'div',
        {
          'data-mock-drawer': 'true',
          'data-title': props.title,
          'data-description': props.description,
          'data-close-disabled': String(props.closeDisabled),
          'data-size': props.size,
          'data-placement': props.placement,
          'data-body-class': props.bodyClassName,
          'data-open': String(props.open),
        },
        props.titleIcon as React.ReactNode,
        props.children as React.ReactNode,
        props.footer as React.ReactNode,
      ),
  };
});

import { TokenTradeDrawer } from './token-trade-drawer';

const address = '0x1111111111111111111111111111111111111111';
const quoteAddress = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const assetAddress = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';

const token: Asset = {
  id: '22222222-2222-4222-8222-222222222222',
  chainId: '33333333-3333-4333-8333-333333333333',
  chainCode: 'bsc',
  symbol: 'BASED',
  name: 'BASED',
  decimals: 18,
  contractAddress: assetAddress,
  coingeckoId: null,
  logoUrl: null,
  isStablecoin: false,
  isCashEquivalent: false,
  isVerified: true,
};

const quoteToken = {
  symbol: 'USDC',
  name: 'USD Coin',
  address: quoteAddress,
  decimals: 18,
  native: false,
};

const outToken = {
  symbol: 'BASED',
  name: 'BASED',
  address: assetAddress,
  decimals: 18,
  native: false,
};

function makeClient(): QueryClient {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(['swap-config'], {
    enabled: true,
    killSwitch: false,
    providerConfigured: true,
    providerMode: 'gateway',
    walletConnectProjectId: '11111111111111111111111111111111',
    buildEnabled: true,
    executionEnabled: true,
    rpcConfigured: true,
    walletAllowlistConfigured: false,
    chains: [
      {
        code: 'bsc',
        chainId: 56,
        name: 'BNB Smart Chain',
        tokens: [
          quoteToken,
          outToken,
          {
            symbol: 'BNB',
            name: 'BNB',
            address: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
            decimals: 18,
            native: true,
          },
        ],
        rpcConfigured: true,
        executionEnabled: true,
      },
    ],
    quoteTtlSeconds: 15,
    maxPriceImpactBps: 200,
    stepUpThresholdUsd: '500.00',
    defaultSlippageBps: 50,
    maxSlippageBps: 200,
  });
  queryClient.setQueryData(['swap-balances', 'bsc', address], {
    chain: 'bsc',
    wallet: address,
    balances: [
      { symbol: 'USDC', address: quoteAddress, decimals: 18, balance: '100.000000000000000000' },
      { symbol: 'BASED', address: assetAddress, decimals: 18, balance: '3.000000000000000000' },
    ],
  });
  queryClient.setQueryData(['token-market-price', token.id], '2.00');
  queryClient.setQueryData(
    ['token-trade-preview', 'bsc', quoteAddress, assetAddress, '', null, address],
    {
      chain: 'bsc',
      tokenIn: quoteToken,
      tokenOut: outToken,
      amountIn: '1.000000000000000000',
      amountOut: '2.000000000000000000',
      minOut: '1.990000000000000000',
      slippageBps: 50,
      priceImpactBps: 10,
      amountInUsd: '1.00',
      amountOutUsd: '1.02',
      gasUsd: '0.01',
      routeId: 'route-ui',
      fetchedAt: '2026-12-26T00:00:00.000Z',
    },
  );
  return queryClient;
}

function renderDrawer(initialMode?: 'buy' | 'sell'): string {
  return renderToStaticMarkup(
    <QueryClientProvider client={makeClient()}>
      <TokenTradeDrawer token={token} initialMode={initialMode} onClose={() => undefined} />
    </QueryClientProvider>,
  );
}

describe('TokenTradeDrawer markup', () => {
  it('renders the buy order drawer sections and footer', () => {
    const html = renderDrawer();

    expect(html).toContain('data-title="Создание ордера · BASED"');
    expect(html).toContain('data-description="BASED · BSC"');
    expect(html).toContain('data-size="lg"');
    expect(html).toContain('data-body-class="p-4"');
    expect(html).toContain('data-close-disabled="false"');
    expect(html).toContain('Защита и отложенная покупка');
    expect(html).toContain('Отложенная покупка');
    expect(html).toContain('Способ сделки');
    expect(html).toContain('Ончейн');
    expect(html).toContain('Сколько USDC потратить');
    expect(html).toContain('Плачу');
    expect(html).toContain('Получите BASED');
    expect(html).toContain('Минимум:');
    expect(html).toContain('Price impact');
    expect(html).toContain('Проскальзывание');
    expect(html).toContain('Мин. выход');
    expect(html).toContain('Купить BASED');
    expect(html).toContain('Отмена');
    expect(html).not.toContain('Подтвердите TOTP');
  });

  it('renders the sell order drawer section', () => {
    const html = renderDrawer('sell');

    expect(html).toContain('data-title="Закрытие ордера · BASED"');
    expect(html).toContain('Сколько BASED продать');
    expect(html).toContain('Получаю');
    expect(html).toContain('P&amp;L по продаже');
    expect(html).toContain('Продать BASED');
  });
});
