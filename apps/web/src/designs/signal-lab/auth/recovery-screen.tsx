import { authV2VerifyRecoveryCode } from '@/features/auth/auth-v2-data';
import { toRussianError } from '@/lib/error-messages';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { FeatherField } from './feather-field';

export function SignalLabRecoveryScreen() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);

    try {
      await authV2VerifyRecoveryCode(code);
      await navigate({ to: '/dashboard' });
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось использовать код восстановления.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="sl-auth-title">Резервный код</h1>
      <p className="sl-auth-sub">
        Используйте один из сохранённых резервных кодов. Каждый код одноразовый.
      </p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        <FeatherField
          id="sl-recovery-code"
          label="Резервный код"
          value={code}
          onChange={(value) => {
            setCode(value);
            if (error) setError('');
          }}
          disabled={loading}
          autoFocus
        />
        {error ? <FeatherAlert>{error}</FeatherAlert> : null}
        <FeatherSubmitButton loading={loading} loadingLabel="Проверяем…">
          Восстановить доступ
        </FeatherSubmitButton>
      </form>
      <div className="sl-auth-links">
        <Link className="sl-auth-link" to="/login">
          Назад ко входу
        </Link>
        <span className="sl-auth-dot" aria-hidden="true" />
        <Link className="sl-auth-link" to="/reset-password">
          Сбросить пароль
        </Link>
      </div>
      <p className="sl-auth-hint">
        Резервный код используется один раз. После входа сгенерируйте новые коды в Настройках →
        Безопасность.
      </p>
    </>
  );
}
