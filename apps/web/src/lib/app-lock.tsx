import { AuthBackdrop, AuthOrbit, BrandMark } from '@/app/app-lock-visual';
import { NexterLogo } from '@/components/nexter-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DesignAppLockProps } from '@/designs/contract';
import { FormError } from '@/features/auth/form-helpers';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useConfirm } from './confirm';
import { useAppLock } from './app-lock-state';
import { isValidLockPin } from './app-lock-crypto';
import { useEffect, useState, type ReactNode } from 'react';

export { LockProvider, useAppLock } from './app-lock-state';
export type { AppLockContextValue } from './app-lock-state';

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
  onResetPinAndLogout,
}: {
  onUnlock: (pin: string) => Promise<boolean>;
  onUnlocked: () => void;
  onResetPinAndLogout: () => Promise<void>;
}) {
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

    await onResetPinAndLogout();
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

export function LegacyAppLock({ view }: DesignAppLockProps) {
  const appLock = useAppLock();

  if (view === 'setup') {
    return <SetupScreen onSave={appLock.savePin} onClose={appLock.closeSetup} />;
  }

  return (
    <UnlockScreen
      onUnlock={appLock.verifyPin}
      onUnlocked={appLock.clearLocked}
      onResetPinAndLogout={appLock.resetPinAndLogout}
    />
  );
}
