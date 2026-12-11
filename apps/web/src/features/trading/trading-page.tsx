import { NavIcon } from '@/components/nav-icon';
import { SectionTabs } from '@/components/section-tabs';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
import { OperationsPage } from '../operations/operations-page';
import { OrdersPage } from '../orders/orders-page';
import { SandboxPage } from '../sandbox/sandbox-page';
import { TestingPage } from '../testing/testing-page';
import { WatchlistPage } from '../watchlist/watchlist-page';
import { TradingOverview } from './trading-overview';
import { tradingTabs, type TradingTab } from './trading-tabs';
import { useNavigate } from '@tanstack/react-router';

export function TradingPage({ tab }: { tab: TradingTab }) {
  const navigate = useNavigate();
  const studio = useStudioDesign();
  const financial = useFinancialDesign();
  const routeByTab: Record<
    TradingTab,
    | '/trading'
    | '/trading/tokens'
    | '/trading/orders'
    | '/trading/operations'
    | '/trading/robots'
    | '/trading/sandbox'
  > = {
    overview: '/trading',
    tokens: '/trading/tokens',
    orders: '/trading/orders',
    operations: '/trading/operations',
    robots: '/trading/robots',
    sandbox: '/trading/sandbox',
  };
  const tabOptions = tradingTabs.map((item) => ({
    value: item.value,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <NavIcon name={item.icon} className="h-4 w-4" />
        {item.label}
      </span>
    ),
  }));
  const sectionTabs = (
    <SegmentedControl
      value={tab}
      options={tabOptions}
      onChange={(next) => void navigate({ to: routeByTab[next] })}
      ariaLabel="Разделы трейдинга"
      role="tablist"
      variant={studio ? 'underline' : financial ? 'financial' : 'default'}
    />
  );

  if (tab === 'tokens') {
    return <WatchlistPage embedded sectionTabs={sectionTabs} />;
  }

  if (tab === 'orders') {
    return <OrdersPage embedded sectionTabs={sectionTabs} />;
  }

  if (tab === 'operations') {
    return <OperationsPage embedded sectionTabs={sectionTabs} />;
  }

  return (
    <div className="space-y-6">
      <SectionTabs
        title="Trading"
        ariaLabel="Разделы трейдинга"
        value={tab}
        tabs={tabOptions}
        onChange={(next) => void navigate({ to: routeByTab[next] })}
      />
      {tab === 'overview' ? <TradingOverview /> : null}
      {tab === 'robots' ? <TestingPage /> : null}
      {tab === 'sandbox' ? <SandboxPage embedded /> : null}
    </div>
  );
}
