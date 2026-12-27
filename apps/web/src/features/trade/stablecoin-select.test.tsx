import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TradeCurrencySelect } from './stablecoin-select';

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
