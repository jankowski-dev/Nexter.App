import { ChainToggle } from '@/components/chain-toggle';
import { HeaderTicker } from '@/components/header-ticker';
import { NavIcon } from '@/components/nav-icon';
import { NexterLogo } from '@/components/nexter-logo';
import { useLiveRefreshing } from '@/components/live-refresh-indicator';
import { useRuntimeSettings } from '@/features/settings/use-settings';
import { Button } from '@/components/ui/button';
import { apiFetch, apiPost, fetchNotificationUnreadCount } from '@/lib/api';
import { UNAUTHORIZED_EVENT } from '@/lib/auth-events';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { NotificationsPanelProvider } from '@/features/notifications/notifications-panel-context';
import { mainNavigation } from './navigation';
import { useWallet, WalletProvider } from '@/lib/wallet-context';
import { LockProvider, useAppLock } from '@/lib/app-lock';
import { ConfirmProvider } from '@/lib/confirm';
import { readTheme, subscribeUiPreference, type ThemePreference } from '@/lib/ui-preferences';
import { DesignProvider, useFinancialDesign, useStudioDesign, type DesignSkin } from '@/lib/design';
import { isLockShortcut } from '@/lib/lock-shortcut';
import { cn } from '@/lib/utils';
import { authMeResponseSchema } from '@nexter/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';

function isSectionActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function navItemClass(skin: DesignSkin, active: boolean, mobile = false): string {
  const base = mobile
    ? 'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs'
    : 'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors';

  if (skin === 'studio') {
    return `${base} ${
      active
        ? 'bg-white/10 font-medium text-white'
        : 'text-zinc-400 hover:bg-white/5 hover:text-white'
    }`;
  }

  if (skin === 'financial') {
    return `${base} ${
      active
        ? 'bg-[#f0ecff] font-medium text-[#6d4aff]'
        : 'text-[#8a8a93] hover:bg-[#f3f1f9] hover:text-[#2f3440]'
    }`;
  }

  return `${base} ${
    active
      ? 'bg-emerald-500/15 font-medium text-emerald-200'
      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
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

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none">
      <rect
        x="4.5"
        y="10"
        width="15"
        height="10.5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8 10V7.5a4 4 0 0 1 8 0V10"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="12" cy="15.2" r="1.3" fill="currentColor" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none">
      <path
        d="M4.5 7.8A2.3 2.3 0 0 1 6.8 5.5h9.9a2 2 0 0 1 2 2v1.1H6.8a2.3 2.3 0 0 0-2.3 2.3v7.8A2.3 2.3 0 0 1 2.2 16.4V7.8Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M5.5 8.6h14.3a2 2 0 0 1 2 2v7.1a2.3 2.3 0 0 1-2.3 2.3H6.8a2.3 2.3 0 0 1-2.3-2.3V8.6Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="17.3" cy="14.2" r="1.2" fill="currentColor" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none">
      <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.5 19.2c.7-3.1 3.1-5 6.5-5s5.8 1.9 6.5 5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none">
      <path
        d="M14 5h3.5A1.5 1.5 0 0 1 19 6.5v11a1.5 1.5 0 0 1-1.5 1.5H14"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="m9 8-4 4 4 4M5 12h9"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
  const studio = useStudioDesign();
  const financial = useFinancialDesign();
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex h-9 items-center gap-0.5 p-1',
        financial
          ? 'rounded-full border border-[#eceaf3] bg-white/90'
          : studio
            ? 'rounded-full border border-zinc-200/70 bg-white/90 shadow-sm'
            : 'rounded-xl border border-zinc-200 bg-white',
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
  const studio = useStudioDesign();
  const financial = useFinancialDesign();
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
          'flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition',
          wallet.connected
            ? 'text-zinc-700 hover:bg-zinc-100'
            : financial
              ? 'bg-[#6d4aff] text-white hover:bg-[#5a37e8] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500'
              : studio
                ? 'bg-[#6c4cf1] text-white hover:bg-[#5b3ee0] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500'
                : 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500',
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
  const studio = useStudioDesign();
  const financial = useFinancialDesign();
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
      <span
        className={cn(
          'text-sm',
          financial ? 'text-[#8a8a93]' : studio ? 'text-zinc-500' : 'text-zinc-600',
        )}
      >
        {date.charAt(0).toUpperCase() + date.slice(1)}
      </span>
      <span className="h-3.5 w-px bg-zinc-200" />
      <span
        className={cn(
          'font-mono text-xs tabular-nums',
          financial ? 'text-[#a7a3b3]' : studio ? 'text-zinc-400' : 'text-zinc-500',
        )}
      >
        {time}
      </span>
    </div>
  );
}

function FinancialStageArt() {
  return (
    <svg className="financial-stage-art" viewBox="0 0 1440 900" fill="none" aria-hidden="true">
      <path
        d="M-40 120C220 40 420 260 640 160C860 60 980 240 1200 180C1320 148 1400 80 1480 60"
        stroke="white"
        strokeWidth="1"
        opacity="0.38"
      />
      <path
        d="M-80 720C180 600 360 780 600 680C840 580 1020 760 1260 640C1360 590 1420 540 1480 520"
        stroke="white"
        strokeWidth="1"
        opacity="0.28"
      />
      <path
        d="M80 20C40 180 160 280 120 420C80 560 200 640 160 820"
        stroke="white"
        strokeWidth="1"
        opacity="0.22"
      />
    </svg>
  );
}

function RouteLoadingOverlay() {
  const active = useRouterState({
    select: (state) => state.status === 'pending' || state.isLoading,
  });
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (active) {
      shownAt.current = Date.now();
      setVisible(true);
      return;
    }

    if (!visible) return;
    const remaining = Math.max(0, 1000 - (Date.now() - shownAt.current));
    const timer = window.setTimeout(() => setVisible(false), remaining);
    return () => window.clearTimeout(timer);
  }, [active, visible]);

  if (!visible) return null;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-white/55 backdrop-blur-[1px]"
      role="status"
      aria-label="Загрузка страницы"
    >
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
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
  useEffect(() => {
    return subscribeUiPreference('nexter-theme', () => setTheme(readTheme()));
  }, []);
  const wallet = useWallet();
  const unreadNotifications = useQuery({
    queryKey: ['notifications-unread-count'],
    queryFn: fetchNotificationUnreadCount,
    refetchInterval: runtime.notificationsPollSeconds * 1000,
  });
  const unreadCount = unreadNotifications.data?.count ?? 0;
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch('/api/v1/auth/me', {}, authMeResponseSchema),
    retry: false,
  });

  useEffect(() => {
    const studio = theme === 'studio';
    const financial = theme === 'financial';
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
    if (financial) {
      document.documentElement.dataset.design = 'financial';
    } else if (studio) {
      document.documentElement.dataset.design = 'studio';
    } else {
      delete document.documentElement.dataset.design;
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        'content',
        theme === 'dark' ? '#202329' : financial ? '#c9c6d4' : studio ? '#e7ebf1' : '#f6f7f9',
      );
  }, [theme]);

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

  const studio = theme === 'studio';
  const financial = theme === 'financial';
  const design = financial ? 'financial' : studio ? 'studio' : 'classic';

  return (
    <DesignProvider skin={design}>
      <NotificationsPanelProvider>
        <div
          className={cn(
            'min-h-dvh text-zinc-900',
            financial ? 'financial-stage' : studio ? 'studio-stage' : 'bg-zinc-50',
          )}
        >
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
          >
            Перейти к содержимому
          </a>

          {financial ? <FinancialStageArt /> : null}

          <div
            className={cn(
              'flex w-full',
              financial ? 'financial-frame' : studio ? 'studio-frame' : 'min-h-dvh',
            )}
          >
            {financial ? (
              <aside className="financial-rail hidden h-full w-[84px] shrink-0 flex-col items-center border-r border-[#eceaf3] bg-[#f8f7fc] p-3 md:flex">
                <Link
                  to="/dashboard"
                  title="Nexter"
                  className="mb-10 flex h-11 w-11 items-center justify-center text-xl font-semibold tracking-tight text-[#2f3440]"
                >
                  Nx<span className="text-[#6d4aff]">_</span>
                </Link>
                <nav
                  aria-label="Основная навигация"
                  className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto"
                >
                  {mainNavigation.map((item) => {
                    const active = isSectionActive(pathname, item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        title={item.label}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex h-11 w-11 items-center justify-center rounded-2xl transition-colors',
                          active
                            ? 'bg-[#f0ecff] text-[#6d4aff]'
                            : 'text-[#8a8a93] hover:bg-[#f3f1f9] hover:text-[#2f3440]',
                        )}
                      >
                        <NavIcon name={item.icon} className="h-5 w-5" />
                        <span className="sr-only">{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
                <div className="mt-4 flex shrink-0 flex-col items-center gap-2 border-t border-[#eceaf3] pt-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#efeafd] text-xs font-semibold text-[#6d4aff]">
                    {(me.data?.user.email ?? 'N').slice(0, 1).toUpperCase()}
                  </span>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    aria-label="Выйти"
                    title="Выйти"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[#8a8a93] transition hover:bg-[#f3f1f9] hover:text-[#2f3440]"
                  >
                    <LogoutIcon />
                  </button>
                </div>
              </aside>
            ) : studio ? (
              <aside className="hidden h-full w-[84px] shrink-0 flex-col items-center bg-[#18181b] p-3 md:flex">
                <Link
                  to="/dashboard"
                  aria-label="Nexter System"
                  className="group relative mb-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors hover:bg-white/5"
                >
                  <NexterLogo
                    lit={8}
                    refreshing={refreshing}
                    className="studio-logo h-10 w-9 shrink-0"
                  />
                  <RailTooltip text="Nexter System" />
                </Link>

                <nav
                  aria-label="Основная навигация"
                  className="flex min-h-0 flex-1 flex-col items-center gap-2"
                >
                  {mainNavigation.map((item) => {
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
            ) : (
              <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-hidden border-r border-zinc-800 bg-[#202329] p-4 md:flex">
                <Link to="/dashboard" className="mb-8 flex shrink-0 items-center gap-3 px-2">
                  <NexterLogo lit={8} refreshing={refreshing} className="h-9 w-8 shrink-0" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold leading-tight text-white">
                      Nexter System
                    </div>
                    <div className="whitespace-nowrap text-[7px] uppercase tracking-[0.08em] text-zinc-400">
                      Analytics and Automation
                    </div>
                  </div>
                </Link>

                <nav
                  aria-label="Основная навигация"
                  className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1"
                >
                  {mainNavigation.map((item) => {
                    const active = isSectionActive(pathname, item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        aria-current={active ? 'page' : undefined}
                        className={navItemClass(design, active)}
                      >
                        <NavIcon name={item.icon} className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>

                <div className="mt-4 shrink-0">
                  <Button
                    className="w-full justify-center gap-2 border-red-400/40 bg-red-500/10 text-red-200 hover:border-red-300/60 hover:bg-red-500/20"
                    variant="danger"
                    title={me.data?.user.email ?? 'Выйти из аккаунта'}
                    onClick={() => void logout()}
                  >
                    <UserIcon />
                    Выйти
                  </Button>
                </div>
              </aside>
            )}

            <div
              className={cn(
                'flex min-w-0 flex-1 flex-col',
                financial ? 'financial-main-column min-h-0' : studio && 'min-h-0 bg-[#f7f8fa]',
              )}
            >
              <header
                className={cn(
                  'sticky top-0 z-40 flex items-center gap-1.5 px-4 sm:gap-3 md:px-6',
                  financial
                    ? 'h-16 border-b border-[#eceaf3] bg-[#fbfbfd]/90 backdrop-blur'
                    : studio
                      ? 'h-16 border-b border-zinc-200/60 bg-[#f7f8fa]/90 backdrop-blur'
                      : 'h-14 border-b border-zinc-200 bg-white',
                )}
              >
                <div className="flex shrink-0 items-center gap-3">
                  <NexterLogo
                    lit={financial ? 0 : 8}
                    refreshing={financial ? false : refreshing}
                    className={cn('h-8 w-7 shrink-0 md:hidden', studio && 'studio-logo')}
                  />
                  <HeaderClock />
                </div>
                <span className="sr-only" role="status" aria-live="polite">
                  {refreshing ? 'Синхронизация данных' : ''}
                </span>

                {financial ? null : <HeaderTicker />}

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
                className={cn(
                  'flex flex-col gap-1 border-b px-2 py-2 md:hidden',
                  financial
                    ? 'border-[#eceaf3] bg-[#f8f7fc]'
                    : studio
                      ? 'border-zinc-800 bg-[#18181b]'
                      : 'border-zinc-800 bg-[#202329]',
                )}
              >
                <div className="flex gap-1 overflow-x-auto">
                  {mainNavigation.map((item) => {
                    const active = isSectionActive(pathname, item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        aria-current={active ? 'page' : undefined}
                        className={navItemClass(design, active, true)}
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
                className={cn(
                  'relative min-w-0 flex-1',
                  financial
                    ? 'financial-main p-5 md:p-8'
                    : studio
                      ? 'studio-main px-5 pb-5 pt-4 md:px-8 md:pb-8 md:pt-4'
                      : 'p-4 md:p-6',
                )}
              >
                <div key={pathname} className="page-enter">
                  <Outlet />
                </div>
                <RouteLoadingOverlay />
              </main>
            </div>
          </div>
        </div>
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
