import { useAppLock } from '@/lib/app-lock';
import { isValidLockPin } from '@/lib/app-lock-crypto';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useEffect, useRef, useState } from 'react';
import { FeatherAlert, FeatherConfirm, FeatherSuccess } from './feather-controls';
import { useFocusTrap } from './feather-focus';
import { useFeatherReducedMotion } from './feather-motion';
import {
  FEATHER_CODE_LENGTH,
  FEATHER_LOCK_COOLDOWN_MS,
  FEATHER_MAX_PIN_ATTEMPTS,
  appendPinDigit,
  lockErrorText,
  removePinDigit,
  waitMs,
} from './feather-model';
import { FeatherShell } from './feather-shell';
import { FeatherKeypad, FeatherPinCapsule } from './feather-pin';

export function FeatherLockUnlock() {
  const { verifyPin, clearLocked, resetPinAndLogout } = useAppLock();
  const reduced = useFeatherReducedMotion();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resetLinkRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(true);
  useFocusTrap(overlayRef);

  useEffect(() => {
    if (cooldownUntil === 0) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cooldownUntil) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  useEffect(() => {
    if (cooldownUntil > 0 && cooldownSeconds === 0 && error) setError('');
  }, [cooldownSeconds, cooldownUntil, error]);

  useEffect(() => {
    if (busy || success || cooldownSeconds > 0 || confirmOpen) return;
    inputRef.current?.focus();
    // Intentionally not re-running on confirmOpen: closing the confirm restores
    // focus to the reset link, not to the PIN input.
  }, [busy, cooldownSeconds, success]);

  async function submit(raw: string = pin) {
    if (busy || success || cooldownSeconds > 0) return;
    if (!isValidLockPin(raw)) {
      setError(lockErrorText('short'));
      inputRef.current?.focus();
      return;
    }

    setBusy(true);
    setError('');

    let ok = false;
    try {
      ok = await verifyPin(raw);
    } catch {
      setBusy(false);
      setError('Не удалось проверить код. Попробуйте ещё раз.');
      return;
    }
    setBusy(false);

    if (!ok) {
      const attempts = failedAttempts + 1;
      setFailedAttempts(attempts);
      setPin('');
      if (!reduced) {
        setShake(true);
        window.setTimeout(() => setShake(false), 500);
      }
      if (attempts >= FEATHER_MAX_PIN_ATTEMPTS) {
        setCooldownUntil(Date.now() + FEATHER_LOCK_COOLDOWN_MS);
        setNow(Date.now());
        setError(lockErrorText('cooldown'));
      } else {
        setError(lockErrorText('wrong', attempts));
      }
      return;
    }

    setSuccess(true);
    setError('');
    await waitMs(450);
    clearLocked();
  }

  function handlePinChange(next: string) {
    setPin(next);
    if (error) setError('');
  }

  function handlePinComplete(next: string) {
    if (busy || success || cooldownSeconds > 0) return;
    void submit(next);
  }

  function handleDigit(digit: string) {
    if (busy || success || cooldownSeconds > 0) return;
    const next = appendPinDigit(pin, digit);
    setPin(next);
    if (error) setError('');
    if (next.length === FEATHER_CODE_LENGTH) void submit(next);
  }

  function handleBackspace() {
    if (busy || success || cooldownSeconds > 0) return;
    setPin(removePinDigit(pin));
    if (error) setError('');
    inputRef.current?.focus();
  }

  function closeConfirm() {
    setConfirmOpen(false);
    window.setTimeout(() => resetLinkRef.current?.focus(), 0);
  }

  async function confirmReset() {
    if (confirmBusy) return;
    setConfirmBusy(true);
    try {
      await resetPinAndLogout();
    } finally {
      setConfirmBusy(false);
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (busy || success || cooldownSeconds > 0) return;
      if (confirmOpen) {
        if (event.key === 'Escape' && !confirmBusy) {
          event.preventDefault();
          closeConfirm();
        }
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable === true
      ) {
        return;
      }

      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        const next = appendPinDigit(pin, event.key);
        setPin(next);
        if (error) setError('');
        if (next.length === FEATHER_CODE_LENGTH) void submit(next);
        return;
      }

      if (event.key === 'Backspace') {
        event.preventDefault();
        setPin(removePinDigit(pin));
        if (error) setError('');
        inputRef.current?.focus();
        return;
      }

      if (event.key === 'Enter') {
        if (tag === 'button' || tag === 'a') return;
        event.preventDefault();
        void submit();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    busy,
    cooldownSeconds,
    confirmOpen,
    confirmBusy,
    pin,
    error,
    failedAttempts,
    reduced,
    success,
  ]);

  if (success) {
    return (
      <FeatherShell overlay meta="Готово" containerRef={overlayRef}>
        <FeatherSuccess title="Разблокировано" subtitle="Сейчас откроем рабочее пространство." />
      </FeatherShell>
    );
  }

  const locked = busy || success || cooldownSeconds > 0;

  return (
    <FeatherShell overlay meta="Заблокировано" containerRef={overlayRef}>
      <h1 className="sl-auth-title sl-auth-title--unlock">С возвращением</h1>
      <p className="sl-auth-caption">Nexter · заблокировано</p>
      <form
        className="sl-auth-form sl-auth-form--pin"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        noValidate
        autoComplete="off"
      >
        <FeatherPinCapsule
          inputId="sl-auth-pin"
          value={pin}
          error={error}
          busy={busy}
          shake={shake}
          disabled={locked}
          inputRef={inputRef}
          onChange={handlePinChange}
          onComplete={handlePinComplete}
        />
        {error ? <FeatherAlert id="sl-auth-pin-error">{error}</FeatherAlert> : null}
        <p className="sl-auth-status" role="status" aria-live="polite">
          {cooldownSeconds > 0 ? `Подождите ${cooldownSeconds} с` : busy ? 'Проверяем…' : ''}
        </p>
        <FeatherKeypad disabled={locked} onDigit={handleDigit} onBackspace={handleBackspace} />
      </form>
      <div className="sl-auth-links sl-auth-links--single">
        <button
          ref={resetLinkRef}
          type="button"
          className="sl-auth-link"
          aria-expanded={confirmOpen}
          aria-controls="sl-auth-reset-confirm"
          onClick={() => setConfirmOpen(true)}
        >
          Забыли код? Сбросить и выйти
        </button>
      </div>
      {confirmOpen ? (
        <FeatherConfirm
          id="sl-auth-reset-confirm"
          text="Сбросить код блокировки и выйти из аккаунта?"
          busy={confirmBusy}
          onCancel={closeConfirm}
          onConfirm={() => void confirmReset()}
        />
      ) : null}
    </FeatherShell>
  );
}
