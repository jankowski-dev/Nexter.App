import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SwapToken } from '@nexter/contracts';
import { StablecoinSelect, TradeCurrencySelect } from './stablecoin-select';

const usdc = {
  symbol: 'USDC',
  name: 'USD Coin',
  address: '0x0000000000000000000000000000000000000001',
  decimals: 6,
  native: false,
} as SwapToken;
const usdt = {
  symbol: 'USDT',
  name: 'Tether',
  address: '0x0000000000000000000000000000000000000002',
  decimals: 18,
  native: false,
} as SwapToken;

describe('StablecoinSelect', () => {
  it('renders a compact trigger with the stablecoin symbol and wallet balance', () => {
    const html = renderToStaticMarkup(
      <StablecoinSelect
        options={[usdc, usdt]}
        value="USDC"
        onChange={() => undefined}
        balances={new Map([['USDC', '123.456789']])}
      />,
    );
    expect(html).toContain('USDC');
    expect(html).toContain('123,4568');
    expect(html).not.toContain('BSC');
    expect(html).toContain('data-testid="stablecoin-select-trigger"');
  });
});


describe('TradeCurrencySelect', () => {
  it('renders a generalized source trigger with icon, symbol and optional balance', () => {
    const html = renderToStaticMarkup(
      <TradeCurrencySelect
        options={[
          { symbol: 'USDT', name: 'Tether', logoUrl: null, balance: '42.5' },
          { symbol: 'USDC', name: 'USD Coin', logoUrl: null, balance: null },
        ]}
        value="USDT"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('data-testid="trade-source-select"');
    expect(html).toContain('USDT');
    expect(html).toContain('42,5');
    expect(html).not.toContain('BSC');
  });
});
