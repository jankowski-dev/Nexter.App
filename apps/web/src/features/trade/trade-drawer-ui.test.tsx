import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Asset } from '@nexter/contracts';
import {
  BorderlessAmountField,
  TradeAutomationBlock,
  TradeCollapsibleBlock,
  TradeDataPanel,
  TradeDrawerHeaderInfo,
  TradeModeToggle,
  TradeProtectionBlock,
  TradeReceiveCard,
  TradeShiftControls,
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


describe('BorderlessAmountField highlight', () => {
  it('applies blue background and text classes for delayed token input', () => {
    const html = renderToStaticMarkup(
      <BorderlessAmountField
        icon={<span>token</span>}
        value="10"
        onValueChange={() => undefined}
        ariaLabel="Количество BASED"
        highlight
      />,
    );
    expect(html).toContain('bg-sky-50');
    expect(html).toContain('text-sky-700');
  });
});

describe('TradeAutomationBlock', () => {
  it('renders one non-collapsible block with take-profit and stop-loss fields', () => {
    const html = renderToStaticMarkup(
      <TradeAutomationBlock
        takeProfitPct="10"
        stopLossPct="5"
        onTakeProfitChange={() => undefined}
        onStopLossChange={() => undefined}
        takeProfitHint="Цель 2,20$"
        stopLossHint="Цель 1,80$"
      />,
    );
    expect(html).toContain('data-testid="trade-automation-block"');
    expect(html).toContain('aria-label="Тейк-профит"');
    expect(html).toContain('aria-label="Стоп-лосс"');
    expect(html).toContain('data-testid="trade-take-profit-input"');
    expect(html).toContain('data-testid="trade-stop-loss-input"');
    expect(html).toContain('+5%');
    expect(html).toContain('−5%');
    expect(html).not.toContain('role="switch"');
  });
});

describe('TradeShiftControls', () => {
  it('renders preset chips, current discount and 1pp step buttons', () => {
    const html = renderToStaticMarkup(
      <TradeShiftControls shiftPct={5} onChange={() => undefined} />,
    );
    expect(html).toContain('data-testid="trade-shift-controls"');
    expect(html).toContain('20%');
    expect(html).toContain('50%');
    expect(html).toContain('−5%');
    expect(html).toContain('aria-label="Уменьшить сдвиг на 1%"');
    expect(html).toContain('aria-label="Увеличить сдвиг на 1%"');
  });
});

describe('TradeDataPanel', () => {
  it('renders preview metrics and a preliminary trade subblock', () => {
    const html = renderToStaticMarkup(
      <TradeDataPanel
        outputLabel="Получите BASED"
        outputValue="2"
        difference={-1.2}
        metrics={{
          minimum: '1,98 BASED',
          gasUsd: '0.12',
          priceImpactBps: 25,
          slippageBps: 50,
          slippageOptions: [10, 50, 100],
          onSlippageChange: () => undefined,
        }}
        subblockTitle="Предварительная сделка"
        subblockRows={[
          { label: 'Курс покупки', value: '0,50' },
          { label: 'Токены', value: '2 BASED' },
          { label: 'Инвестиции', value: '1,00 $' },
          { label: 'Тейки и стоп', value: '+10% / −5%' },
        ]}
      />,
    );
    expect(html).toContain('data-testid="trade-data-panel"');
    expect(html).toContain('Получите BASED');
    expect(html).toContain('Минимум');
    expect(html).toContain('Газ');
    expect(html).toContain('Price impact');
    expect(html).toContain('Проскальзывание');
    expect(html).toContain('Предварительная сделка');
    expect(html).toContain('Курс покупки');
    expect(html).toContain('Тейки и стоп');
  });

  it('omits exchange metrics for a delayed trade and shows its subblock', () => {
    const html = renderToStaticMarkup(
      <TradeDataPanel
        outputLabel="Получите BASED"
        outputValue="2,105"
        difference={null}
        metrics={null}
        delayed
        subblockTitle="Отложенная сделка"
        subblockRows={[
          { label: 'Курс покупки', value: '0,475' },
          { label: 'Сдвиг', value: '−5%' },
          { label: 'Токены', value: '2,105 BASED' },
          { label: 'Инвестиции', value: '1,00 $' },
        ]}
      />,
    );
    expect(html).toContain('Отложенная сделка');
    expect(html).toContain('−5%');
    expect(html).not.toContain('Минимум');
    expect(html).not.toContain('Price impact');
  });
});
