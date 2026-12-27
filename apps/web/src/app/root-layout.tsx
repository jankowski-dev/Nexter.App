import { useLiveRefreshing } from '@/components/live-refresh-indicator';
import { useRuntimeSettings } from '@/features/settings/use-settings';
import { NotificationsPanelProvider } from '@/features/notifications/notifications-panel-context';
import { apiPost, fetchNotificationUnreadCount } from '@/lib/api';
import { UNAUTHORIZED_EVENT } from '@/lib/auth-events';
import { LockProvider, useAppLock } from '@/lib/app-lock';
import { ConfirmProvider } from '@/lib/confirm';
import { isLockShortcut } from '@/lib/lock-shortcut';
import {
  applyDocumentAppearance,
  readTheme,
  resolveAppearance,
  resolvePageScope,
  subscribeUiPreference,
  type ThemePreference,
} from '@/lib/ui-preferences';
import { WalletProvider } from '@/lib/wallet-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { SignalShell } from './signal-shell';

function RouteLoadingOverlay() {
  const active = useRouterState({
    select: (state) => state.status === 'pending' || state.isLoading,
  });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }

    // Avoid flashing a blocking spinner for fast client-side transitions.
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, [active]);

  if (!visible) return null;

  return (
    <div
      className="route-loading-overlay absolute inset-0 z-30 flex items-center justify-center bg-white/55 backdrop-blur-[1px]"
      role="status"
      aria-label="Загрузка страницы"
    >
      <span className="route-loading-spinner h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
    </div>
  );
}

function RootLayoutContent() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const appLock = useAppLock();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const refreshing = useLiveRefreshing();
  const runtime = useRuntimeSettings();
  const [theme, setTheme] = useState<ThemePreference>(() => readTheme());

  useEffect(() => subscribeUiPreference('nexter-theme', () => setTheme(readTheme())), []);

  const unreadNotifications = useQuery({
    queryKey: ['notifications-unread-count'],
    queryFn: fetchNotificationUnreadCount,
    refetchInterval: runtime.notificationsPollSeconds * 1000,
  });
  const unreadCount = unreadNotifications.data?.count ?? 0;

  useEffect(() => {
    applyDocumentAppearance(resolveAppearance(theme));
  }, [theme]);

  useEffect(() => {
    const scope = resolvePageScope(pathname);
    if (scope) {
      document.documentElement.dataset.pageScope = scope;
    } else {
      delete document.documentElement.dataset.pageScope;
    }
    return () => {
      delete document.documentElement.dataset.pageScope;
    };
  }, [pathname]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (
        !isLockShortcut({
          key: event.key,
          code: event.code,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          target: event.target as HTMLElement | null,
        })
      ) {
        return;
      }
      event.preventDefault();
      appLock.lock();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appLock]);

  useEffect(() => {
    const onUnauthorized = (): void => {
      appLock.clearLocked();
      queryClient.clear();

      if (window.location.pathname !== '/login') {
        void navigate({ to: '/login', replace: true });
      }
    };

    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);

    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [appLock, navigate, queryClient]);

  async function logout() {
    try {
      await apiPost('/api/v1/auth/logout', {});
    } finally {
      appLock.clearLocked();
      queryClient.clear();
      await navigate({ to: '/login' });
    }
  }

  const page = (
    <div className="page-enter">
      <Outlet />
    </div>
  );

  return (
    <NotificationsPanelProvider>
      <SignalShell
        pathname={pathname}
        refreshing={refreshing}
        unreadCount={unreadCount}
        onLogout={logout}
      >
        {page}
        <RouteLoadingOverlay />
      </SignalShell>
    </NotificationsPanelProvider>
  );
}

export function RootLayout() {
  return (
    <WalletProvider>
      <ConfirmProvider>
        <LockProvider>
          <RootLayoutContent />
        </LockProvider>
      </ConfirmProvider>
    </WalletProvider>
  );
}
