import { authV2VerifyTwoFactor } from '@/features/auth/auth-v2-data';
import { toRussianError } from '@/lib/error-messages';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FeatherCodeInput } from './feather-code-input';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { FEATHER_CODE_LENGTH, normalizeCodeDigits, waitMs } from './feather-model';

export function SignalLabTwoFactorScreen() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [success, setSuccess] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (success) titleRef.current?.focus();
  }, [success]);

  function handleCodeChange(next: string) {
    setCode(next);
    if (error) setError('');
    if (invalid) setInvalid(false);
    if (success) setSuccess(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || done) return;

    const digits = normalizeCodeDigits(code);
    if (digits.length < FEATHER_CODE_LENGTH) {
      setInvalid(true);
      setSuccess(false);
      setError('Введите все шесть цифр');
      setFocusKey((key) => key + 1);
      return;
    }

    setError('');
    setInvalid(false);
    setLoading(true);

    try {
      await authV2VerifyTwoFactor(digits);
      setSuccess(true);
      setDone(true);
      await waitMs(280);
      await navigate({ to: '/dashboard' });
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось подтвердить код.'));
      setInvalid(true);
      setSuccess(false);
      setCode('');
      setFocusKey((key) => key + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 ref={titleRef} className="sl-auth-title" tabIndex={-1}>
        Подтвердите вход
      </h1>
      <p className="sl-auth-sub">Введите шесть цифр из приложения-аутентификатора.</p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        <FeatherCodeInput
          legend="Код из приложения-аутентификатора"
          value={code}
          onChange={handleCodeChange}
          invalid={invalid}
          success={success}
          disabled={loading || done}
          errorId={error ? 'sl-2fa-error' : undefined}
          focusKey={focusKey}
          autoFocus
        />
        {error ? <FeatherAlert id="sl-2fa-error">{error}</FeatherAlert> : null}
        <FeatherSubmitButton
          loading={loading}
          loadingLabel="Проверяем…"
          done={done}
          doneLabel="Готово"
        >
          Подтвердить
        </FeatherSubmitButton>
      </form>
      <p className="sr-only" role="status" aria-live="polite">
        {success ? 'Код подтверждён' : ''}
      </p>
      <div className="sl-auth-links">
        <Link className="sl-auth-link" to="/login">
          Назад ко входу
        </Link>
        <span className="sl-auth-dot" aria-hidden="true" />
        <Link className="sl-auth-link" to="/recovery">
          Резервный код
        </Link>
      </div>
      <p className="sl-auth-foot">Код обновляется каждые 30 секунд</p>
    </>
  );
}
