import { AuthBackdrop, AuthOrbit, BrandMark } from '@/app/app-lock-visual';
import { NexterLogo } from '@/components/nexter-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormError } from '@/features/auth/form-helpers';
import { apiPost } from '@/lib/api';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useConfirm } from './confirm';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createLockPin,
  isValidLockPin,
  verifyLockPin,
  type StoredLockPin,
} from './app-lock-crypto';
import { readIdleLockMinutes, subscribeUiPreference } from './ui-preferences';

const PIN_KEY = 'nexter-lock-pin-v1';
const LOCKED_KEY = 'nexter-app-locked-v1';
const LAST_ACTIVITY_KEY = 'nexter-last-activity-v1';

interface AppLockContextValue {
  locked: boolean;
  hasPin: boolean;
  lock: () => void;
  openSetup: () => void;
  removePin: () => void;
  resetPin: () => void;
  clearLocked: () => void;
}

const noop = () => undefined;

const AppLockContext = createContext<AppLockContextValue>({
  locked: false,
  hasPin: false,
  lock: noop,
  openSetup: noop,
  removePin: noop,
  resetPin: noop,
  clearLocked: noop,
});

function readStoredPin(): StoredLockPin | null {
  try {
    const raw = localStorage.getItem(PIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLockPin>;
    if (
      typeof parsed.salt !== 'string' ||
      typeof parsed.hash !== 'string' ||
      typeof parsed.iterations !== 'number'
    ) {
      return null;
    }

    return { salt: parsed.salt, hash: parsed.hash, iterations: parsed.iterations };
  } catch {
    return null;
  }
}

function readLocked(): boolean {
  try {
    return localStorage.getItem(LOCKED_KEY) === '1';
  } catch {
    return false;
  }
}

function readLastActivity(): number {
  try {
    const value = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    return Number.isFinite(value) && value > 0 ? value : Date.now();
  } catch {
    return Date.now();
  }
}

function writeLastActivity(value: number): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(value));
  } catch {
    // Storage may be unavailable; the current tab still tracks activity.
  }
}

function writeLocked(value: boolean): void {
  try {
    if (value) localStorage.setItem(LOCKED_KEY, '1');
    else localStorage.removeItem(LOCKED_KEY);
  } catch {
    // Storage may be unavailable; the in-memory state still works.
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function LockShell({ children }: { children: ReactNode }) {
  return (
    <div
      className="auth-page auth-page--lock lock-overlay"
      data-revealed="true"
      role="dialog"
      aria-modal="true"
      aria-label="Блокировка Nexter"
    >
      <div className="auth-scene">
        <AuthBackdrop />
        <div className="auth-visual">
          <div className="auth-hero auth-hero--static">
            <AuthOrbit />
            <span className="auth-hero-halo" aria-hidden="true" />
            <NexterLogo continuous className="auth-logo auth-hero-logo" />
          </div>
        </div>
        <main className="auth-panel-wrap" id="lock-panel">
          <section className="auth-panel">
            <header className="auth-panel-head">
              <div className="auth-panel-brand">
                <BrandMark small />
                <span>Nexter</span>
              </div>
            </header>
            <div className="auth-content">{children}</div>
          </section>
        </main>
      </div>
    </div>
  );
}

function UnlockScreen({
  onUnlock,
  onUnlocked,
  onResetPin,
}: {
  onUnlock: (pin: string) => Promise<boolean>;
  onUnlocked: () => void;
  onResetPin: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(Date.now());

  useBodyScrollLock(true);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  async function submit(value = pin) {
    if (busy || success) return;
    if (cooldownSeconds > 0) return;
    if (!isValidLockPin(value)) {
      setError('Введите 6 цифр');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const ok = await onUnlock(value);
      if (!ok) {
        const attempts = failedAttempts + 1;
        setFailedAttempts(attempts);
        setShake(true);
        window.setTimeout(() => setShake(false), 500);
        setPin('');
        if (attempts >= 5) {
          setCooldownUntil(Date.now() + 30_000);
          setNow(Date.now());
          setError('Слишком много попыток. Подождите 30 секунд.');
        } else {
          setError(`Неверный код. Осталось попыток: ${5 - attempts}.`);
        }
        return;
      }

      setSuccess(true);
      setError('');
      await delay(240);
      onUnlocked();
    } finally {
      setBusy(false);
    }
  }

  async function resetAndLogout() {
    if (
      !(await confirm({
        title: 'Сбросить код блокировки?',
        description:
          'Код будет удалён, приложение выйдет из аккаунта. Для входа снова понадобятся пароль и код 2FA.',
        confirmLabel: 'Сбросить и выйти',
        variant: 'danger',
      }))
    ) {
      return;
    }

    onResetPin();
    try {
      await apiPost('/api/v1/auth/logout', {});
    } finally {
      queryClient.clear();
      await navigate({ to: '/login' });
    }
  }

  return (
    <LockShell>
      <div className="space-y-5">
        <div className="text-center">
          <h1 className="text-xl font-semibold">
            {success ? 'Разблокировано' : 'Приложение заблокировано'}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {success
              ? 'Сейчас откроем рабочее пространство.'
              : 'Введите 6-значный код, чтобы продолжить.'}
          </p>
        </div>

        {error ? <FormError>{error}</FormError> : null}

        <form
          className={`space-y-4 ${shake ? 'auth-shake' : ''}`}
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Input
            className="auth-code-input"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="off"
            aria-label="Код блокировки"
            placeholder="••••••"
            value={pin}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, '');
              setPin(next);
              setError('');
              if (next.length === 6 && !busy && !success && cooldownSeconds === 0) {
                void submit(next);
              }
            }}
            autoFocus
            disabled={busy || success || cooldownSeconds > 0}
          />
          <div
            className="min-h-5 text-center text-xs text-zinc-500"
            role="status"
            aria-live="polite"
          >
            {success
              ? 'Разблокировано'
              : cooldownSeconds > 0
                ? `Подождите ${cooldownSeconds} с`
                : busy
                  ? 'Проверяем…'
                  : ''}
          </div>
          <Button
            className="w-full"
            type="submit"
            disabled={busy || success || cooldownSeconds > 0 || pin.length !== 6}
          >
            {busy ? 'Проверяем…' : 'Разблокировать'}
          </Button>
        </form>

        <div className="text-center text-sm">
          <button type="button" className="auth-panel-link" onClick={() => void resetAndLogout()}>
            Забыли код? Сбросить и выйти
          </button>
        </div>
      </div>
    </LockShell>
  );
}

function SetupScreen({
  onSave,
  onClose,
}: {
  onSave: (pin: string) => Promise<void>;
  onClose: () => void;
}) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useBodyScrollLock(true);

  async function submit() {
    setError('');
    if (!isValidLockPin(pin)) {
      setError('Код должен состоять из 6 цифр.');
      return;
    }
    if (pin !== confirm) {
      setError('Коды не совпадают.');
      return;
    }

    setBusy(true);
    try {
      await onSave(pin);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось сохранить код.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <LockShell>
      <div className="space-y-5">
        <div className="text-center">
          <h1 className="text-xl font-semibold">Код блокировки</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Придумайте 6 цифр для быстрой разблокировки. Код хранится только на этом устройстве.
          </p>
        </div>

        {error ? <FormError>{error}</FormError> : null}

        <form
          className="space-y-4"
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Input
            className="auth-code-input"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="off"
            aria-label="Новый код блокировки"
            placeholder="Новый код"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
            autoFocus
            disabled={busy}
          />
          <Input
            className="auth-code-input"
            type="password"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="off"
            aria-label="Повторите код блокировки"
            placeholder="Повторите код"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value.replace(/\D/g, ''))}
            disabled={busy}
          />

          <Button className="w-full" type="submit" disabled={busy}>
            {busy ? 'Сохраняем…' : 'Сохранить и заблокировать'}
          </Button>
        </form>

        <div className="text-center text-sm">
          <button type="button" className="auth-panel-link" onClick={onClose} disabled={busy}>
            Отмена
          </button>
        </div>

        <p className="text-center text-xs leading-relaxed text-zinc-500">
          Это экран приватности, а не замена паролю и 2FA. Он скрывает данные от случайных глаз, но
          не защищает от злоумышленника с доступом к устройству.
        </p>
      </div>
    </LockShell>
  );
}

export function LockProvider({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(readLocked);
  const [hasPin, setHasPin] = useState(() => Boolean(readStoredPin()));
  const [setupOpen, setSetupOpen] = useState(false);
  const [idleMinutes, setIdleMinutes] = useState(readIdleLockMinutes);

  useEffect(() => {
    return subscribeUiPreference('nexter-idle-lock-minutes', () =>
      setIdleMinutes(readIdleLockMinutes()),
    );
  }, []);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === LOCKED_KEY) setLocked(event.newValue === '1');
      if (event.key === PIN_KEY) setHasPin(Boolean(readStoredPin()));
    }

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const lock = useCallback(() => {
    if (!readStoredPin()) {
      setSetupOpen(true);
      return;
    }
    writeLocked(true);
    setLocked(true);
  }, []);

  useEffect(() => {
    if (!hasPin || locked || setupOpen || idleMinutes <= 0) return;

    let lastActivity = readLastActivity();
    let lastPersistedAt = 0;
    const markActive = () => {
      const now = Date.now();
      lastActivity = now;
      if (now - lastPersistedAt >= 1000) {
        lastPersistedAt = now;
        writeLastActivity(now);
      }
    };
    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'wheel',
      'focus',
    ];
    for (const event of events) {
      window.addEventListener(event, markActive, { passive: true });
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') markActive();
    };
    document.addEventListener('visibilitychange', onVisibility);

    function onActivityStorage(event: StorageEvent) {
      if (event.key !== LAST_ACTIVITY_KEY) return;
      const value = Number(event.newValue);
      if (Number.isFinite(value) && value > 0) lastActivity = Math.max(lastActivity, value);
    }
    window.addEventListener('storage', onActivityStorage);

    const timer = window.setInterval(() => {
      const shared = readLastActivity();
      if (shared > lastActivity) lastActivity = shared;
      if (Date.now() - lastActivity >= idleMinutes * 60_000) lock();
    }, 15_000);

    return () => {
      for (const event of events) {
        window.removeEventListener(event, markActive);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onActivityStorage);
      window.clearInterval(timer);
    };
  }, [hasPin, idleMinutes, lock, locked, setupOpen]);

  const unlock = useCallback(async (pin: string) => {
    const stored = readStoredPin();
    if (!stored) return false;
    const valid = await verifyLockPin(pin, stored);
    if (valid) writeLastActivity(Date.now());
    return valid;
  }, []);

  const savePin = useCallback(async (pin: string) => {
    const stored = await createLockPin(pin);
    localStorage.setItem(PIN_KEY, JSON.stringify(stored));
    setHasPin(true);
    setSetupOpen(false);
    writeLocked(true);
    setLocked(true);
  }, []);

  const resetPin = useCallback(() => {
    try {
      localStorage.removeItem(PIN_KEY);
    } catch {
      // Ignore storage failures.
    }
    setHasPin(false);
  }, []);

  const removePin = useCallback(() => {
    resetPin();
    writeLocked(false);
    setLocked(false);
  }, [resetPin]);

  const clearLocked = useCallback(() => {
    writeLocked(false);
    setLocked(false);
  }, []);

  const value = useMemo<AppLockContextValue>(
    () => ({
      locked,
      hasPin,
      lock,
      openSetup: () => setSetupOpen(true),
      removePin,
      resetPin,
      clearLocked,
    }),
    [clearLocked, hasPin, lock, locked, removePin, resetPin],
  );

  return (
    <AppLockContext.Provider value={value}>
      {children}
      {setupOpen ? <SetupScreen onSave={savePin} onClose={() => setSetupOpen(false)} /> : null}
      {locked ? (
        <UnlockScreen onUnlock={unlock} onUnlocked={clearLocked} onResetPin={resetPin} />
      ) : null}
    </AppLockContext.Provider>
  );
}

export function useAppLock(): AppLockContextValue {
  return useContext(AppLockContext);
}
