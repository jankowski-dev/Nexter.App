import type { NavIconName } from '@/components/nav-icon';

export type TradingTab = 'overview' | 'tokens' | 'operations' | 'robots' | 'sandbox';

export const tradingTabs: ReadonlyArray<{
  value: TradingTab;
  label: string;
  icon: NavIconName;
}> = [
  { value: 'overview', label: 'Обзор', icon: 'dashboard' },
  { value: 'tokens', label: 'Токены', icon: 'watchlist' },
  { value: 'operations', label: 'Операции', icon: 'operations' },
  { value: 'robots', label: 'Роботы', icon: 'testing' },
  { value: 'sandbox', label: 'Песочница', icon: 'sandbox' },
];
