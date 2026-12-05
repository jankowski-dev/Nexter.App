import type { NavIconName } from '@/components/nav-icon';
import { messages } from '@/lib/i18n';

export type MainRoute =
  | '/dashboard'
  | '/trading'
  | '/finance'
  | '/workspace'
  | '/secure'
  | '/settings';

export interface MainNavigationItem {
  to: MainRoute;
  label: string;
  icon: NavIconName;
}

export const mainNavigation: readonly MainNavigationItem[] = [
  { to: '/dashboard', label: messages.nav.dashboard, icon: 'dashboard' },
  { to: '/trading', label: messages.nav.trading, icon: 'crypto' },
  { to: '/finance', label: messages.nav.finance, icon: 'finance' },
  { to: '/workspace', label: messages.nav.workspace, icon: 'tasks' },
  { to: '/secure', label: messages.nav.secure, icon: 'vault' },
  { to: '/settings', label: messages.nav.settings, icon: 'settings' },
];
