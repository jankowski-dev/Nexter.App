import { authV2FetchStatus, authV2Setup } from '@/features/auth/auth-v2-data';
import { toRussianError } from '@/lib/error-messages';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { FeatherAlert, FeatherSubmitButton } from './feather-controls';
import { FeatherField } from './feather-field';
import { passwordStrengthLabel } from './feather-model';

export function SignalLabSetupScreen() {
  const navigate = useNavigate();
  const [setupToken, setSetupToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const status = useQuery({
    queryKey: ['auth-status'],
    queryFn: authV2FetchStatus,
    retry: false,
  });

  function clearErrorOnEdit() {
    if (error) setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');

    if (password !== confirm) {
      setError('Пароли не совпадают');
      return;
    }

    setLoading(true);
    try {
      const result = await authV2Setup({ setupToken, email, password });
      setRecoveryCodes(result.recoveryCodes);
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось создать владельца.'));
    } finally {
      setLoading(false);
    }
  }

  if (status.data?.initialized) {
    return (
      <>
        <h1 className="sl-auth-title">Nexter уже настроен</h1>
        <p className="sl-auth-sub">
          Владелец уже создан. Войдите со своим паролем и кодом двухфакторной аутентификации.
        </p>
        <div className="sl-auth-actions">
          <Link to="/login" className="sl-auth-submit">
            Перейти ко входу
          </Link>
        </div>
        <p className="sl-auth-hint">
          Кабинет Nexter создаётся один раз. Восстановление доступа доступно по резервному коду.
        </p>
      </>
    );
  }

  if (recoveryCodes.length > 0) {
    return (
      <>
        <h1 className="sl-auth-title">Сохраните коды восстановления</h1>
        <p className="sl-auth-sub">
          Они показываются один раз. Каждый код одноразовый и нужен для восстановления доступа.
        </p>
        <div className="sl-auth-codes">
          {recoveryCodes.map((code) => (
            <code key={code}>{code}</code>
          ))}
        </div>
        <p className="sl-auth-foot sl-auth-foot--tight">
          Коды сохранены? После продолжения они больше не будут показаны.
        </p>
        <div className="sl-auth-actions">
          <FeatherSubmitButton
            type="button"
            onClick={() => void navigate({ to: '/setup-2fa' })}
          >
            Я сохранил коды — продолжить
          </FeatherSubmitButton>
        </div>
        <p className="sl-auth-hint">
          Дальше подключите двухфакторную аутентификацию по QR-коду.
        </p>
      </>
    );
  }

  const strength = passwordStrengthLabel(password);
  const strengthTone =
    strength.score === 3 ? 'is-strong' : strength.score === 2 ? 'is-medium' : 'is-weak';

  return (
    <>
      <h1 className="sl-auth-title">Создание кабинета</h1>
      <p className="sl-auth-sub">
        Создайте единственного владельца Nexter. Токен настройки задан в окружении сервера.
      </p>
      <form className="sl-auth-form" onSubmit={submit} noValidate autoComplete="off">
        <FeatherField
          id="sl-setup-email"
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
          id="sl-setup-token"
          label="Токен настройки"
          type="password"
          value={setupToken}
          onChange={(value) => {
            setSetupToken(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
        />
        <FeatherField
          id="sl-setup-password"
          label="Пароль (минимум 12 символов)"
          type="password"
          minLength={12}
          value={password}
          onChange={(value) => {
            setPassword(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
        />
        <div className="sl-auth-strength">
          <div className="sl-auth-strength-bars" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className={
                  index < strength.score
                    ? `sl-auth-strength-bar ${strengthTone}`
                    : 'sl-auth-strength-bar'
                }
              />
            ))}
          </div>
          <span className="sl-auth-strength-label">Сила пароля: {strength.label}</span>
        </div>
        <FeatherField
          id="sl-setup-confirm"
          label="Повторите пароль"
          type="password"
          minLength={12}
          value={confirm}
          onChange={(value) => {
            setConfirm(value);
            clearErrorOnEdit();
          }}
          disabled={loading}
        />
        {error ? <FeatherAlert>{error}</FeatherAlert> : null}
        <FeatherSubmitButton loading={loading} loadingLabel="Создаём…">
          Создать владельца
        </FeatherSubmitButton>
      </form>
      <div className="sl-auth-links">
        <span>Уже есть кабинет?</span>
        <Link className="sl-auth-link" to="/login">
          Войти
        </Link>
      </div>
      <p className="sl-auth-hint">
        После создания владельца вы получите коды восстановления и подключите 2FA. Пароль — не короче
        12 символов.
      </p>
    </>
  );
}
