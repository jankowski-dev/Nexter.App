import {
  authV2EnableTwoFactor,
  authV2ErrorCode,
  authV2StartTwoFactorSetup,
} from '@/features/auth/auth-v2-data';
import { toRussianError } from '@/lib/error-messages';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FeatherCodeInput } from './feather-code-input';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { normalizeCodeDigits } from './feather-model';

export function SignalLabSetup2faScreen() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [focusKey, setFocusKey] = useState(0);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void authV2StartTwoFactorSetup()
      .then((result) => {
        setQrDataUrl(result.qrDataUrl);
        setSecret(result.secret);
      })
      .catch((requestError: unknown) => {
        const code = authV2ErrorCode(requestError);
        if (code === 'AUTH_REQUIRED') {
          void navigate({ to: '/login' });
          return;
        }
        if (code === 'TOTP_ALREADY_ENABLED') {
          void navigate({ to: '/dashboard' });
          return;
        }
        setError(toRussianError(requestError, 'Не удалось начать настройку 2FA.'));
      });
  }, [navigate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !qrDataUrl) return;
    setError('');
    setInvalid(false);
    setLoading(true);

    try {
      await authV2EnableTwoFactor(normalizeCodeDigits(code));
      await navigate({ to: '/dashboard' });
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось включить 2FA.'));
      setInvalid(true);
      setFocusKey((key) => key + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="sl-auth-title">Включите 2FA</h1>
      <p className="sl-auth-sub">
        Отсканируйте QR-код в Google Authenticator, 1Password, Authy или аналогичном приложении.
      </p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        {qrDataUrl ? (
          <div className="sl-auth-qr">
            <img src={qrDataUrl} alt="QR-код для TOTP" width={176} height={176} />
          </div>
        ) : (
          <div className="sl-auth-qr sl-auth-qr--pending">Готовим QR-код…</div>
        )}
        {secret ? (
          <div className="sl-auth-secret-wrap">
            <p className="sl-auth-note">Если QR не читается, введите секрет вручную:</p>
            <code className="sl-auth-secret">{secret}</code>
          </div>
        ) : null}
        <FeatherCodeInput
          legend="Код из приложения"
          value={code}
          onChange={(next) => {
            setCode(next);
            if (error) setError('');
            if (invalid) setInvalid(false);
          }}
          invalid={invalid}
          disabled={loading || !qrDataUrl}
          errorId={error ? 'sl-setup-2fa-error' : undefined}
          focusKey={focusKey}
        />
        {error ? <FeatherAlert id="sl-setup-2fa-error">{error}</FeatherAlert> : null}
        <FeatherSubmitButton
          loading={loading}
          loadingLabel="Проверяем…"
          disabled={!qrDataUrl}
        >
          Включить 2FA
        </FeatherSubmitButton>
      </form>
      <div className="sl-auth-links">
        <Link className="sl-auth-link" to="/login">
          Назад ко входу
        </Link>
        <span className="sl-auth-dot" aria-hidden="true" />
        <span className="sl-auth-links-note">
          После включения понадобится код при каждом входе
        </span>
      </div>
      <p className="sl-auth-hint">
        Сохраните секрет в надёжном месте. Резервные коды созданы при регистрации владельца.
      </p>
    </>
  );
}
