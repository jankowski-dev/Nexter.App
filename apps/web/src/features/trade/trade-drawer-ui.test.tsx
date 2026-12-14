import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Asset } from '@nexter/contracts';
import {
  BorderlessAmountField,
  TradeCollapsibleBlock,
  TradeDrawerHeaderInfo,
  TradeModeToggle,
  TradeProtectionBlock,
  TradeReceiveCard,
} from './trade-drawer-ui';

const asset = {
  id: 'asset-based',
  chainId: 'chain-bsc',
  chainCode: 'bsc',
  symbol: 'BASED',
  name: 'Based',
  decimals: 18,
  contractAddress: '0x0000000000000000000000000000000000000001',
  coingeckoId: null,
  logoUrl: null,
  isStablecoin: false,
  isCashEquivalent: false,
  isVerified: true,
} as Asset;

describe('TradeDrawerHeaderInfo', () => {
  it('renders the shared header with token, network badge, divider and action', () => {
    const html = renderToStaticMarkup(
      <TradeDrawerHeaderInfo
        token={asset}
        chainCode="bsc"
        chainName="BNB Smart Chain"
        actionLabel="Создание ордера"
      />,
    );
    expect(html).toContain('data-testid="trade-header"');
    expect(html).toContain(asset.symbol);
    expect(html).toContain(asset.name);
    expect(html).toContain('BNB Smart Chain');
    expect(html).toContain('Создание ордера');
    expect(html).toContain('<svg');
    expect(html).toContain('data-testid="trade-header-network-badge"');
  });
});

describe('TradeModeToggle', () => {
  it('shows the target mode icon label and disables when requested', () => {
    const onchain = renderToStaticMarkup(
      <TradeModeToggle channel="onchain" onToggle={() => undefined} />,
    );
    expect(onchain).toContain('aria-label="Переключить на ручной режим"');
    const manual = renderToStaticMarkup(
      <TradeModeToggle channel="manual" onToggle={() => undefined} disabled />,
    );
    expect(manual).toContain('aria-label="Переключить на ончейн режим"');
    expect(manual).toContain('disabled');
  });
});

describe('BorderlessAmountField', () => {
  it('renders a borderless big amount input with placeholder 999 and icon toggle', () => {
    const html = renderToStaticMarkup(
      <BorderlessAmountField
        icon={<span>icon</span>}
        onIconClick={() => undefined}
        iconLabel="Вводить в BASED"
        value=""
        onValueChange={() => undefined}
        ariaLabel="Сумма покупки"
      />,
    );
    expect(html).toContain('placeholder="999"');
    expect(html).toContain('aria-label="Сумма покупки"');
    expect(html).toContain('aria-label="Вводить в BASED"');
    expect(html).toContain('text-[40px]');
    expect(html).not.toContain('rounded-xl border');
  });
});

describe('TradeCollapsibleBlock', () => {
  it('renders children only while the switch is on', () => {
    const off = renderToStaticMarkup(
      <TradeCollapsibleBlock
        id="delayed"
        title="Отложенная покупка"
        checked={false}
        onCheckedChange={() => undefined}
      >
        <span>hidden content</span>
      </TradeCollapsibleBlock>,
    );
    expect(off).toContain('role="switch"');
    expect(off).toContain('aria-checked="false"');
    expect(off).not.toContain('hidden content');

    const on = renderToStaticMarkup(
      <TradeCollapsibleBlock
        id="delayed"
        title="Отложенная покупка"
        checked
        onCheckedChange={() => undefined}
      >
        <span>visible content</span>
      </TradeCollapsibleBlock>,
    );
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('visible content');
  });
});

describe('TradeProtectionBlock', () => {
  it('renders collapsible protection blocks with switch and hidden content', () => {
    const off = renderToStaticMarkup(
      <TradeProtectionBlock
        tone="sky"
        title="Тейк-профит"
        checked={false}
        onCheckedChange={() => undefined}
        value=""
        onValueChange={() => undefined}
        chips={[5, 10, 20, 50]}
      />,
    );
    expect(off).toContain('role="switch"');
    expect(off).toContain('aria-checked="false"');
    expect(off).toContain('Выключено');
    expect(off).not.toContain('aria-label="Тейк-профит"');
    const on = renderToStaticMarkup(
      <TradeProtectionBlock
        tone="sky"
        title="Тейк-профит"
        checked
        onCheckedChange={() => undefined}
        value="10"
        onValueChange={() => undefined}
        chips={[5, 10, 20, 50]}
        hint="Цель 2,20$ · +10,00 $"
      />,
    );
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('aria-label="Тейк-профит"');
    expect(on).toContain('+10%');
    expect(on).toContain('+5%');
    expect(on).toContain('Цель 2,20$');
  });
});

describe('TradeReceiveCard', () => {
  it('renders one receive card containing minimum, gas, impact and slippage', () => {
    const html = renderToStaticMarkup(
      <TradeReceiveCard
        receiveLabel="Получите BASED"
        receiveValue="2"
        difference={-1.2}
        minimum="1,98"
        gasUsd="0.12"
        priceImpactBps={25}
        slippageBps={50}
        slippageOptions={[10, 50, 100]}
        onSlippageChange={() => undefined}
      />,
    );
    expect(html).toContain('data-testid="trade-receive-card"');
    expect(html).toContain('Получите BASED');
    expect(html).toContain('Минимум');
    expect(html).toContain('Газ');
    expect(html).toContain('Price impact');
    expect(html).toContain('Проскальзывание');
    expect(html).toContain('Разница к рынку');
  });
});
