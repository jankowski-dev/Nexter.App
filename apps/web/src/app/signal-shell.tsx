import { ChainToggle } from '@/components/chain-toggle';
import { HeaderTicker } from '@/components/header-ticker';
import { NavIcon } from '@/components/nav-icon';
import { NexterLogo } from '@/components/nexter-logo';
import { LockIcon, LogoutIcon, WalletIcon } from '@/components/shell-icons';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { useAppLock } from '@/lib/app-lock';
import { useSignalPreferences } from '@/lib/ui-preferences';
import { useWallet } from '@/lib/wallet-context';
import { cn } from '@/lib/utils';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { visibleMainNavigation } from './navigation';

function isSectionActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function SignalRailTooltip({ text }: { text: string }) {
  return (
    <span role="tooltip" className="signal-rail-tooltip">
      {text}
    </span>
  );
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function SignalClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const time = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  const date = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  return (
    <span className="signal-clock" title={date.charAt(0).toUpperCase() + date.slice(1)}>
      {time}
    </span>
  );
}

function SignalWalletControl() {
  const wallet = useWallet();
  const busy = wallet.connecting || wallet.restoring;
  const label = wallet.connected
    ? shortAddress(wallet.address ?? '')
    : wallet.restoring
      ? 'Восстанавливаю…'
      : wallet.connecting
        ? 'Подключаю…'
        : 'Подключить';

  return (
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
        'signal-top-btn signal-wallet-btn inline-flex items-center justify-center',
        wallet.connected && 'is-connected',
      )}
    >
      <WalletIcon />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export function SignalShell({
  pathname,
  refreshing,
  unreadCount,
  onLogout,
  children,
}: {
  pathname: string;
  refreshing: boolean;
  unreadCount: number;
  onLogout: () => void | Promise<void>;
  children: ReactNode;
}) {
  const wallet = useWallet();
  const appLock = useAppLock();
  const signalPreferences = useSignalPreferences();
  const reduceMotion = signalPreferences.motion === 'reduce';
  const showTicker = signalPreferences.ticker !== 'off';
  const navigation = visibleMainNavigation();
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const mobileActiveRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const track = mobileTrackRef.current;
    const active = mobileActiveRef.current;
    if (!track || !active) return;
    const trackRect = track.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const target =
      track.scrollLeft +
      (activeRect.left - trackRect.left) -
      (track.clientWidth - activeRect.width) / 2;
    const reduced =
      reduceMotion ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    track.scrollTo({
      left: Math.max(0, target),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [pathname, reduceMotion]);

  return (
    <div className="signal-app min-h-dvh">
      <a
        href="#main"
        className="signal-skip-link sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
      >
        Перейти к содержимому
      </a>

      <div className="signal-frame flex min-h-dvh w-full">
        <aside className="signal-rail hidden md:flex">
          <Link
            to="/dashboard"
            aria-label="Nexter System"
            className="signal-rail-logo group relative flex items-center justify-center"
          >
            <NexterLogo
              refreshing={refreshing && !reduceMotion}
              continuous={!reduceMotion}
              className="signal-rail-morph"
            />
            <SignalRailTooltip text="Nexter System" />
          </Link>

          <nav
            aria-label="Основная навигация"
            className="signal-rail-nav flex min-h-0 flex-col items-center"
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
                    'signal-rail-item group relative flex items-center justify-center',
                    active && 'is-active',
                  )}
                >
                  <NavIcon name={item.icon} className="signal-rail-icon" />
                  <span className="sr-only">{item.label}</span>
                  <SignalRailTooltip text={item.label} />
                </Link>
              );
            })}
          </nav>

          <div className="signal-rail-foot flex shrink-0 flex-col items-center">
            <button
              type="button"
              onClick={() => void onLogout()}
              aria-label="Выйти"
              className="signal-rail-item group relative flex items-center justify-center"
            >
              <LogoutIcon className="signal-rail-logout-icon" />
              <SignalRailTooltip text="Выйти" />
            </button>
          </div>
        </aside>

        <div className="signal-column flex min-w-0 flex-1 flex-col">
          <header className="signal-topbar relative sticky top-0 z-40 flex items-center">
            {showTicker ? <HeaderTicker className="signal-ticker" /> : null}
            <span className="sr-only" role="status" aria-live="polite">
              {refreshing ? 'Синхронизация данных' : ''}
            </span>

            <div className="signal-topbar-right flex shrink-0 items-center">
              <SignalWalletControl />
              <NotificationBell unreadCount={unreadCount} />
              <ChainToggle
                value={wallet.chain}
                onChange={wallet.selectChain}
                className="signal-top-btn signal-chain-btn"
                labelClassName="hidden md:inline"
              />
              <SignalClock />
              <button
                type="button"
                onClick={appLock.lock}
                aria-label="Заблокировать приложение"
                title="Заблокировать"
                className="signal-top-btn signal-top-btn-icon inline-flex items-center justify-center md:hidden"
              >
                <LockIcon />
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                aria-label="Выйти"
                title="Выйти"
                className="signal-top-btn signal-top-btn-icon signal-top-btn-danger inline-flex items-center justify-center md:hidden"
              >
                <LogoutIcon className="h-4 w-4" />
              </button>
            </div>

            {wallet.error ? (
              <div
                role="alert"
                className="signal-wallet-error absolute right-4 top-full z-40 mt-2 flex max-w-sm items-start gap-2 px-3 py-2 text-xs"
              >
                <span>{wallet.error}</span>
                <button
                  type="button"
                  aria-label="Закрыть сообщение"
                  className="signal-wallet-error-close shrink-0"
                  onClick={wallet.clearError}
                >
                  ✕
                </button>
              </div>
            ) : null}
          </header>

          <nav aria-label="Мобильная навигация" className="signal-mobile-nav md:hidden">
            <div ref={mobileTrackRef} className="signal-mobile-track">
              {navigation.map((item) => {
                const active = isSectionActive(pathname, item.to);
                return (
                  <Link
                    key={item.to}
                    ref={active ? mobileActiveRef : undefined}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'signal-mobile-item inline-flex items-center gap-1.5',
                      active && 'is-active',
                    )}
                  >
                    <NavIcon name={item.icon} className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          <main id="main" className="signal-main relative min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
