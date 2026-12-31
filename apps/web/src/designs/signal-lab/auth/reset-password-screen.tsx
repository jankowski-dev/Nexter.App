import { authV2ResetPassword } from '@/features/auth/auth-v2-data';
import { toRussianError } from '@/lib/error-messages';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { FeatherField } from './feather-field';

export function SignalLabResetPasswordScreen() {
  const [email, setEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newCodes, setNewCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function clearErrorOnEdit() {
    if (error) setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }
    setLoading(true);

    try {
      const result = await authV2ResetPassword({ email, recoveryCode, newPassword });
      setNewCodes(result.recoveryCodes);
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось сбросить пароль.'));
    } finally {
      setLoading(false);
    }
  }

  if (newCodes.length > 0) {
    return (
      <>
        <h1 className="sl-auth-title">Пароль обновлён</h1>
        <p className="sl-auth-sub">
          Сохраните новые коды восстановления. Старые коды больше не действуют.
        </p>
        <div className="sl-auth-codes">
          {newCodes.map((code) => (
            <code key={code}>{code}</code>
          ))}
        </div>
        <div className="sl-auth-actions">
          <Link to="/login" className="sl-auth-submit">
            Войти
          </Link>
        </div>
        <p className="sl-auth-hint">
          Новые коды восстановления показываются один раз. Храните их офлайн.
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="sl-auth-title">Новый пароль</h1>
      <p className="sl-auth-sub">
        Подтвердите личность резервным кодом и задайте новый пароль. Email используется только как
        логин.
      </p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        <FeatherField
          id="sl-reset-email"
          label="Email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(value) => {
            setEmail(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
          autoFocus
        />
        <FeatherField
          id="sl-reset-recovery"
          label="Код восстановления"
          value={recoveryCode}
          onChange={(value) => {
            setRecoveryCode(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
        />
        <FeatherField
          id="sl-reset-password"
          label="Новый пароль (минимум 12 символов)"
          type="password"
          minLength={12}
          value={newPassword}
          onChange={(value) => {
            setNewPassword(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
        />
        <FeatherField
          id="sl-reset-confirm"
          label="Повторите пароль"
          type="password"
          minLength={12}
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
        />
        {error ? <FeatherAlert>{error}</FeatherAlert> : null}
        <FeatherSubmitButton loading={loading} loadingLabel="Меняем…">
          Сохранить пароль
        </FeatherSubmitButton>
      </form>
      <div className="sl-auth-links">
        <Link className="sl-auth-link" to="/login">
          Назад ко входу
        </Link>
        <span className="sl-auth-dot" aria-hidden="true" />
        <Link className="sl-auth-link" to="/recovery">
          Резервный код
        </Link>
      </div>
      <p className="sl-auth-hint">
        После сброса старые коды восстановления перестанут действовать — сохраните новые.
      </p>
    </>
  );
}
