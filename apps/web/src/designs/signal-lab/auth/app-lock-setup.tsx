import { useAppLock } from '@/lib/app-lock';
import { isValidLockPin } from '@/lib/app-lock-crypto';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { FeatherField } from './feather-field';
import { useFocusTrap } from './feather-focus';
import { FEATHER_CODE_LENGTH } from './feather-model';
import { FeatherShell } from './feather-shell';

function sanitizePinInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, FEATHER_CODE_LENGTH);
}

export function FeatherLockSetup() {
  const { savePin, closeSetup } = useAppLock();
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(true);
  useFocusTrap(overlayRef);

  useEffect(() => {
    firstInputRef.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');

    if (!isValidLockPin(pin)) {
      setError('Код должен состоять из 6 цифр.');
      firstInputRef.current?.focus();
      return;
    }
    if (pin !== confirm) {
      setError('Коды не совпадают.');
      return;
    }

    setBusy(true);
    try {
      await savePin(pin);
    } catch (saveError) {
      setError(
        saveError instanceof Error && saveError.message
          ? saveError.message
          : 'Не удалось сохранить код.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <FeatherShell overlay meta="Блокировка" containerRef={overlayRef}>
      <h1 className="sl-auth-title sl-auth-title--unlock">Код блокировки</h1>
      <p className="sl-auth-sub">
        Придумайте 6 цифр для быстрой разблокировки. Код хранится только на этом устройстве.
      </p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        <FeatherField
          id="sl-lock-new"
          label="Новый код блокировки"
          type="password"
          inputMode="numeric"
          maxLength={FEATHER_CODE_LENGTH}
          value={pin}
          onChange={(value) => {
            setPin(sanitizePinInput(value));
            if (error) setError('');
          }}
          disabled={busy}
          inputRef={firstInputRef}
        />
        <FeatherField
          id="sl-lock-repeat"
          label="Повторите код блокировки"
          type="password"
          inputMode="numeric"
          maxLength={FEATHER_CODE_LENGTH}
          value={confirm}
          onChange={(value) => {
            setConfirm(sanitizePinInput(value));
            if (error) setError('');
          }}
          disabled={busy}
        />
        {error ? <FeatherAlert>{error}</FeatherAlert> : null}
        <FeatherSubmitButton loading={busy} loadingLabel="Сохраняем…">
          Сохранить и заблокировать
        </FeatherSubmitButton>
      </form>
      <div className="sl-auth-links sl-auth-links--single">
        <button type="button" className="sl-auth-link" onClick={closeSetup} disabled={busy}>
          Отмена
        </button>
      </div>
      <p className="sl-auth-hint">
        Это экран приватности, а не замена паролю и 2FA. Он скрывает данные от случайных глаз, но не
        защищает от злоумышленника с доступом к устройству.
      </p>
    </FeatherShell>
  );
}
