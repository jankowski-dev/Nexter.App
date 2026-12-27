import { ApiError, apiPost } from '@/lib/api';
import { apiErrorReason, toRussianError } from '@/lib/error-messages';
import { twoFactorSetupResponseSchema, twoFactorVerifyResponseSchema } from '@nexter/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type FormEvent } from 'react';

export function Setup2faPage() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void apiPost('/api/v1/auth/2fa/setup', {}, twoFactorSetupResponseSchema)
      .then((result) => {
        setQrDataUrl(result.qrDataUrl);
        setSecret(result.secret);
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof ApiError && requestError.code === 'AUTH_REQUIRED') {
          void navigate({ to: '/login' });
          return;
        }
        if (
          requestError instanceof ApiError &&
          apiErrorReason(requestError) === 'TOTP_ALREADY_ENABLED'
        ) {
          void navigate({ to: '/dashboard' });
          return;
        }
        setError(toRussianError(requestError, 'Не удалось начать настройку 2FA.'));
      });
  }, [navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await apiPost('/api/v1/auth/2fa/enable', { code }, twoFactorVerifyResponseSchema);
      await navigate({ to: '/dashboard' });
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось включить 2FA.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="eyebrow">Два фактора</div>
      <h2>Включите 2FA</h2>
      <p className="sub">
        Отсканируйте QR-код в Google Authenticator, 1Password, Authy или аналогичном приложении.
      </p>
      {error ? (
        <div className="fa-auth-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      ) : null}
      {qrDataUrl ? (
        <div
          className="fa-card tight"
          style={{
            display: 'flex',
            justifyContent: 'center',
            background: 'var(--surface-soft)',
            marginBottom: 12,
          }}
        >
          <img
            src={qrDataUrl}
            alt="QR-код для TOTP"
            style={{ width: 176, height: 176, display: 'block' }}
          />
        </div>
      ) : (
        <div
          className="fa-card tight"
          style={{
            display: 'flex',
            justifyContent: 'center',
            background: 'var(--surface-soft)',
            marginBottom: 12,
            color: 'var(--muted)',
            fontSize: 12,
          }}
        >
          Готовим QR-код…
        </div>
      )}
      {secret ? (
        <div className="fa-small fa-muted" style={{ marginBottom: 12 }}>
          Если QR не читается, введите секрет вручную:
          <code
            className="fa-code-block"
            style={{ display: 'block', marginTop: 4, userSelect: 'all', textAlign: 'center' }}
          >
            {secret}
          </code>
        </div>
      ) : null}
      <form onSubmit={submit} autoComplete="off" noValidate>
        <label className="fa-field">
          <span>Код из приложения</span>
          <input
            className="fa-input"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="off"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            required
          />
        </label>
        <button className="fa-btn primary submit" type="submit" disabled={loading || !qrDataUrl}>
          {loading ? 'Проверяем…' : 'Включить 2FA'}
        </button>
      </form>
      <div className="fa-auth-links">
        <span>После включения понадобится код при каждом входе</span>
        <Link to="/login">Назад ко входу</Link>
      </div>
      <div className="fa-auth-hint">
        Сохраните секрет в надёжном месте. Резервные коды созданы при регистрации владельца.
      </div>
    </>
  );
}
