import { NavIcon } from '@/components/nav-icon';
import { SectionTabs } from '@/components/section-tabs';
import { OperationsPage } from '../operations/operations-page';
import { SandboxPage } from '../sandbox/sandbox-page';
import { TestingPage } from '../testing/testing-page';
import { WatchlistPage } from '../watchlist/watchlist-page';
import { TradingOverview } from './trading-overview';
import { tradingTabs, type TradingTab } from './trading-tabs';
import { useNavigate } from '@tanstack/react-router';

export function TradingPage({ tab }: { tab: TradingTab }) {
  const navigate = useNavigate();
  const routeByTab: Record<
    TradingTab,
    | '/trading'
    | '/trading/tokens'
    | '/trading/operations'
    | '/trading/robots'
    | '/trading/sandbox'
  > = {
    overview: '/trading',
    tokens: '/trading/tokens',
    operations: '/trading/operations',
    robots: '/trading/robots',
    sandbox: '/trading/sandbox',
  };

  return (
    <div className="space-y-6">
      <SectionTabs
        title="Трейдинг"
        ariaLabel="Разделы трейдинга"
        value={tab}
        tabs={tradingTabs.map((item) => ({
          value: item.value,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <NavIcon name={item.icon} className="h-4 w-4" />
              {item.label}
            </span>
          ),
        }))}
        onChange={(next) => void navigate({ to: routeByTab[next] })}
      />
      {tab === 'overview' ? <TradingOverview /> : null}
      {tab === 'tokens' ? <WatchlistPage embedded /> : null}
      {tab === 'operations' ? <OperationsPage embedded /> : null}
      {tab === 'robots' ? <TestingPage /> : null}
      {tab === 'sandbox' ? <SandboxPage embedded /> : null}
    </div>
  );
}
