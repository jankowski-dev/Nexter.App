import { ChainToggle } from '@/components/chain-toggle';
import { HeaderTicker } from '@/components/header-ticker';
import { NavIcon } from '@/components/nav-icon';
import { NexterLogo } from '@/components/nexter-logo';
import { LockIcon, LogoutIcon, UserIcon, WalletIcon } from '@/components/shell-icons';
import { useLiveRefreshing } from '@/components/live-refresh-indicator';
import { useRuntimeSettings } from '@/features/settings/use-settings';
import { Button } from '@/components/ui/button';
import { apiPost, fetchNotificationUnreadCount } from '@/lib/api';
import { UNAUTHORIZED_EVENT } from '@/lib/auth-events';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { NotificationsPanelProvider } from '@/features/notifications/notifications-panel-context';
import { visibleMainNavigation } from './navigation';
import { SignalShell } from './signal-shell';
import { useWallet, WalletProvider } from '@/lib/wallet-context';
import { LockProvider, useAppLock } from '@/lib/app-lock';
import { ConfirmProvider } from '@/lib/confirm';
import {
  applyDocumentAppearance,
  isSignalTheme,
  readServerUiV2Enabled,
  readTheme,
  readUiVersion,
  resolveAppearance,
  resolveUi2Scope,
  subscribeUiPreference,
  type ThemePreference,
  type UiVersion,
} from '@/lib/ui-preferences';
import { Ui2ScopeProvider } from '@/lib/ui-v2';
import { DesignProvider } from '@/lib/design';
import { isLockShortcut } from '@/lib/lock-shortcut';
import { cn } from '@/lib/utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';

function isSectionActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function navItemClass(active: boolean, mobile = false): string {
  const base = mobile
    ? 'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs'
    : 'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors';

  return `${base} ${
    active
      ? 'bg-white/10 font-medium text-white'
      : 'text-zinc-400 hover:bg-white/5 hover:text-white'
  }`;
}

function RailTooltip({ text }: { text: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {text}
    </span>
  );
}

function HeaderGroup({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex h-9 items-center gap-0.5 rounded-full border border-zinc-200/70 bg-white/90 p-1 shadow-sm',
        className,
      )}
    >
      {children}
    </div>
  );
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function WalletControls() {
  const wallet = useWallet();
  const busy = wallet.connecting || wallet.restoring;

  return (
    <HeaderGroup label="Кошелёк">
      <button
        type="button"
        aria-label={wallet.connected ? 'Отключить кошелёк' : 'Подключить кошелёк'}
        title={
          wallet.connected
            ? (wallet.address ?? undefined)
            : !wallet.projectId
              ? 'WalletConnect не настроен на сервере'
              : 'Подключить кошелёк'
        }
        disabled={!wallet.connected && (busy || !wallet.projectId)}
        onClick={() => void (wallet.connected ? wallet.disconnect() : wallet.connect())}
        className={cn(
          'flex h-7 items-center gap-1.5 rounded-xl px-2 text-xs font-medium transition',
          wallet.connected
            ? 'text-zinc-700 hover:bg-zinc-100'
            : 'bg-[#6c4cf1] text-white hover:bg-[#5b3ee0] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500',
        )}
      >
        <WalletIcon />
        <span className="hidden sm:inline">
          {wallet.connected
            ? shortAddress(wallet.address ?? '')
            : wallet.restoring
              ? 'Восстанавливаю…'
              : wallet.connecting
                ? 'Подключаю…'
                : 'Подключить'}
        </span>
      </button>
    </HeaderGroup>
  );
}

function HeaderClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const date = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const time = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);

  return (
    <div className="hidden items-center gap-2.5 sm:flex">
      <span className="text-sm text-zinc-500">{date.charAt(0).toUpperCase() + date.slice(1)}</span>
      <span className="h-3.5 w-px bg-zinc-200" />
      <span className="font-mono text-xs tabular-nums text-zinc-400">{time}</span>
    </div>
  );
}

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
  const [uiVersion, setUiVersion] = useState<UiVersion>(() => readUiVersion());
  useEffect(() => {
    return subscribeUiPreference('nexter-theme', () => setTheme(readTheme()));
  }, []);
  useEffect(() => {
    return subscribeUiPreference('nexter-ui-version', () => setUiVersion(readUiVersion()));
  }, []);
  const wallet = useWallet();
  const unreadNotifications = useQuery({
    queryKey: ['notifications-unread-count'],
    queryFn: fetchNotificationUnreadCount,
    refetchInterval: runtime.notificationsPollSeconds * 1000,
  });
  const unreadCount = unreadNotifications.data?.count ?? 0;

  const serverUiV2Enabled = readServerUiV2Enabled() && runtime.uiV2Enabled;
  const signalTheme = isSignalTheme(theme);
  const ui2Scope =
    resolveUi2Scope(pathname, uiVersion, serverUiV2Enabled, theme) ??
    (signalTheme ? 'settings-workspace' : null);

  useEffect(() => {
    applyDocumentAppearance(resolveAppearance(theme, uiVersion, serverUiV2Enabled));
  }, [theme, uiVersion, serverUiV2Enabled]);

  useEffect(() => {
    if (ui2Scope) {
      document.documentElement.dataset.uiScope = ui2Scope;
    } else {
      delete document.documentElement.dataset.uiScope;
    }
    return () => {
      delete document.documentElement.dataset.uiScope;
    };
  }, [ui2Scope]);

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

  const navigation = visibleMainNavigation();
  const page = (
    <div className="page-enter">
      <Ui2ScopeProvider active={ui2Scope !== null}>
        <Outlet />
      </Ui2ScopeProvider>
    </div>
  );

  return (
    <DesignProvider skin={signalTheme ? 'signal' : 'studio'}>
      <NotificationsPanelProvider>
        {signalTheme ? (
          <SignalShell
            pathname={pathname}
            refreshing={refreshing}
            unreadCount={unreadCount}
            onLogout={logout}
          >
            {page}
            <RouteLoadingOverlay />
          </SignalShell>
        ) : (
          <div className="studio-stage min-h-dvh text-zinc-900">
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
            >
              Перейти к содержимому
            </a>

            <div className="studio-frame flex w-full">
              <aside className="hidden h-full w-[84px] shrink-0 flex-col items-center bg-[#18181b] p-3 md:flex">
                <Link
                  to="/dashboard"
                  aria-label="Nexter System"
                  className="group relative mb-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors hover:bg-white/5"
                >
                  <NexterLogo refreshing={refreshing} className="studio-logo h-10 w-9 shrink-0" />
                  <RailTooltip text="Nexter System" />
                </Link>

                <nav
                  aria-label="Основная навигация"
                  className="flex min-h-0 flex-1 flex-col items-center gap-2"
                >
                  {navigation.map((item) => {
                    const active = isSectionActive(pathname, item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        aria-label={item.label}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-colors',
                          active
                            ? 'bg-white/10 text-white'
                            : 'text-zinc-400 hover:bg-white/5 hover:text-white',
                        )}
                      >
                        <NavIcon name={item.icon} className="h-5 w-5" />
                        <span className="sr-only">{item.label}</span>
                        <RailTooltip text={item.label} />
                      </Link>
                    );
                  })}
                </nav>

                <div className="mt-4 flex shrink-0 flex-col items-center border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={() => void logout()}
                    aria-label="Выйти"
                    className="group relative flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/10 hover:text-white"
                  >
                    <LogoutIcon />
                    <RailTooltip text="Выйти" />
                  </button>
                </div>
              </aside>

              <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#f7f8fa]">
                <header className="sticky top-0 z-40 flex h-16 items-center gap-1.5 border-b border-zinc-200/60 bg-[#f7f8fa]/90 px-4 backdrop-blur sm:gap-3 md:px-6">
                  <div className="flex shrink-0 items-center gap-3">
                    <HeaderClock />
                  </div>
                  <span className="sr-only" role="status" aria-live="polite">
                    {refreshing ? 'Синхронизация данных' : ''}
                  </span>

                  <HeaderTicker />

                  <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                    <WalletControls />

                    <HeaderGroup label="Уведомления">
                      <NotificationBell unreadCount={unreadCount} />
                    </HeaderGroup>

                    <HeaderGroup label="Сеть кошелька">
                      <ChainToggle
                        value={wallet.chain}
                        onChange={wallet.selectChain}
                        iconOnly
                        className="gap-0 border-0 bg-transparent p-0"
                      />
                    </HeaderGroup>

                    <Button
                      className="h-8 w-8 px-0 md:hidden"
                      variant="ghost"
                      aria-label="Заблокировать приложение"
                      title="Заблокировать"
                      onClick={appLock.lock}
                    >
                      <LockIcon />
                    </Button>
                    <Button
                      className="gap-1.5 px-2 md:hidden"
                      variant="danger"
                      onClick={() => void logout()}
                    >
                      <UserIcon />
                      Выйти
                    </Button>
                  </div>

                  {wallet.error ? (
                    <div
                      role="alert"
                      className="absolute right-4 top-full z-40 mt-2 flex max-w-sm items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 shadow-lg"
                    >
                      <span>{wallet.error}</span>
                      <button
                        type="button"
                        aria-label="Закрыть сообщение"
                        className="shrink-0 rounded px-1 text-red-500 hover:bg-red-100"
                        onClick={wallet.clearError}
                      >
                        ✕
                      </button>
                    </div>
                  ) : null}
                </header>

                <nav
                  aria-label="Мобильная навигация"
                  className="flex flex-col gap-1 border-b border-zinc-800 bg-[#18181b] px-2 py-2 md:hidden"
                >
                  <div className="flex gap-1 overflow-x-auto">
                    {navigation.map((item) => {
                      const active = isSectionActive(pathname, item.to);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          aria-current={active ? 'page' : undefined}
                          className={navItemClass(active, true)}
                        >
                          <NavIcon name={item.icon} className="h-3.5 w-3.5 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </nav>

                <main
                  id="main"
                  className="studio-main relative min-w-0 flex-1 px-5 pb-5 pt-4 md:px-8 md:pb-8 md:pt-4"
                >
                  {page}
                  <RouteLoadingOverlay />
                </main>
              </div>
            </div>
          </div>
        )}
      </NotificationsPanelProvider>
    </DesignProvider>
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
