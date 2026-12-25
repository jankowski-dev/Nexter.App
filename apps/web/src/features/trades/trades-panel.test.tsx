import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TradeGroupSummary } from '@nexter/contracts';
import { formatUsd } from '@/lib/format';
import { TradeGroupBlock } from './trades-panel';

const closedGroup = {
  id: 'group-1',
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
  status: 'closed',
  openedAt: '2026-11-01T00:00:00.000Z',
  closedAt: '2026-12-01T00:00:00.000Z',
  buyUsd: '100.00',
  sellUsd: '130.00',
  realizedPnlUsd: '30.00',
  unrealizedPnlUsd: null,
  totalPnlUsd: '30.00',
  priceUpdatedAt: null,
  priceFetchedAt: null,
  priceSource: null,
  gasUsd: '0',
  remainingAmount: '0',
  initialAmount: '10',
  costBasisUsd: '100.00',
  remainingCostBasisUsd: '0',
  returnPct: '30.00',
  holdingDays: 30,
  source: 'manual',
  notes: null,
  stopLossPct: null,
  takeProfitPct: null,
  quality: {
    assetVerified: true,
    chainKnown: true,
    contractKnown: true,
    networkFeeIncluded: true,
    reconciled: true,
  },
} as TradeGroupSummary;

describe('TradeGroupBlock closed metrics', () => {
  it('shows total invested, average price and revenue in the Signal order row', () => {
    const html = renderToStaticMarkup(
      <TradeGroupBlock
        group={closedGroup}
        logos={new Map()}
        onOpen={() => undefined}
        showStatus
        showClosedDate
      />,
    );

    expect(html).toContain('st-order-row');
    expect(html).toContain('Средний курс');
    expect(html).toContain('Инвестировано');
    expect(html).toContain('Выручка');
    expect(html).toContain(formatUsd(closedGroup.buyUsd));
    expect(html).toContain('>10<');
    expect(html).toContain('открыта');
    expect(html).toContain('закрыта');
    expect(html).toContain('01.11.2026');
    expect(html).toContain('01.12.2026');
    expect(html).toContain('aria-label="Открыть сделку BASED"');
    expect(html).toContain('Детали');
    expect(html).not.toContain('hover:border-emerald-300');
  });
});
