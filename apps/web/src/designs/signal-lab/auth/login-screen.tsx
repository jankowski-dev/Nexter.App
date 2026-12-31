import { authV2IsInvalidCredentials, authV2Login } from '@/features/auth/auth-v2-data';
import { toRussianError } from '@/lib/error-messages';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { FeatherField, FeatherPasswordField } from './feather-field';
import { validateLoginFields, waitMs, type LoginFieldErrors } from './feather-model';

export function SignalLabLoginScreen() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function clearFieldError(key: 'email' | 'password') {
    setFieldErrors((current) => {
      if (current[key] === undefined) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateEmail(value: string) {
    setEmail(value);
    clearFieldError('email');
    if (error) setError('');
  }

  function updatePassword(value: string) {
    setPassword(value);
    clearFieldError('password');
    if (error) setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const trimmed = email.trim();
    const errors = validateLoginFields(trimmed, password);
    if (errors.email !== undefined || errors.password !== undefined) {
      setFieldErrors(errors);
      setError('');
      return;
    }

    setFieldErrors({});
    setError('');
    setLoading(true);

    try {
      const result = await authV2Login({ email: trimmed, password });
      await waitMs(280);

      if (result.requires2fa) {
        await navigate({ to: '/2fa' });
      } else if (result.requires2faSetup) {
        await navigate({ to: '/setup-2fa' });
      } else {
        await navigate({ to: '/dashboard' });
      }
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось войти. Попробуйте ещё раз.'));
      if (authV2IsInvalidCredentials(requestError)) {
        setFieldErrors({ email: '', password: '' });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="sl-auth-title">Вход в Nexter</h1>
      <p className="sl-auth-sub">Введите данные владельца, чтобы продолжить.</p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        <FeatherField
          id="sl-login-email"
          label="Email"
          type="email"
          inputMode="email"
          value={email}
          onChange={updateEmail}
          error={fieldErrors.email}
          disabled={loading}
          autoFocus
        />
        <FeatherPasswordField
          id="sl-login-password"
          label="Пароль"
          value={password}
          onChange={updatePassword}
          error={fieldErrors.password}
          disabled={loading}
        />
        {error ? <FeatherAlert>{error}</FeatherAlert> : null}
        <FeatherSubmitButton loading={loading} loadingLabel="Проверяем…">
          Войти
        </FeatherSubmitButton>
      </form>
      <div className="sl-auth-links">
        <Link className="sl-auth-link" to="/reset-password">
          Забыли пароль?
        </Link>
        <span className="sl-auth-dot" aria-hidden="true" />
        <Link className="sl-auth-link" to="/recovery">
          Резервный код
        </Link>
      </div>
      <div className="sl-auth-links sl-auth-links--muted">
        <span>Первый запуск?</span>
        <Link className="sl-auth-link" to="/setup">
          Создать кабинет
        </Link>
      </div>
    </>
  );
}
