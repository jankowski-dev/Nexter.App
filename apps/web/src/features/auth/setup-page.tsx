import { apiFetch, apiPost } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { authStatusResponseSchema, setupResponseSchema } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';

function passwordStrengthLabel(password: string): { score: number; label: string } {
  const length = password.length;
  if (length >= 12) return { score: 3, label: 'надёжный' };
  if (length >= 8) return { score: 2, label: 'достаточный' };
  if (length >= 1) return { score: 1, label: 'слабый' };
  return { score: 0, label: 'введите пароль' };
}

export function SetupPage() {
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
    queryFn: () => apiFetch('/api/v1/auth/status', {}, authStatusResponseSchema),
    retry: false,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');

    if (password !== confirm) {
      setError('Пароли не совпадают');
      return;
    }

    setLoading(true);

    try {
      const result = await apiPost(
        '/api/v1/auth/setup',
        { setupToken, email, password },
        setupResponseSchema,
      );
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
        <div className="eyebrow">Первый запуск</div>
        <h2>Nexter уже настроен</h2>
        <p className="sub">
          Владелец уже создан. Войдите со своим паролем и кодом двухфакторной аутентификации.
        </p>
        <Link to="/login" className="fa-btn primary submit">
          Перейти ко входу
        </Link>
        <div className="fa-auth-hint">
          Кабинет Nexter создаётся один раз. Восстановление доступа доступно по резервному коду.
        </div>
      </>
    );
  }

  if (recoveryCodes.length > 0) {
    return (
      <>
        <div className="eyebrow">Первый запуск</div>
        <h2>Сохраните коды восстановления</h2>
        <p className="sub">
          Они показываются один раз. Каждый код одноразовый и нужен для восстановления доступа.
        </p>
        <div className="fa-recovery-grid">
          {recoveryCodes.map((code) => (
            <code key={code}>{code}</code>
          ))}
        </div>
        <div className="fa-auth-hint" style={{ marginTop: 0, marginBottom: 14 }}>
          Коды сохранены? После продолжения они больше не будут показаны.
        </div>
        <button
          type="button"
          className="fa-btn primary submit"
          style={{ display: 'flex', width: '100%' }}
          onClick={() => void navigate({ to: '/setup-2fa' })}
        >
          Я сохранил коды — продолжить
        </button>
        <div className="fa-auth-hint">
          Дальше подключите двухфакторную аутентификацию по QR-коду.
        </div>
      </>
    );
  }

  const strength = passwordStrengthLabel(password);
  return (
    <>
      <div className="eyebrow">Первый запуск</div>
      <h2>Создание кабинета</h2>
      <p className="sub">
        Создайте единственного владельца Nexter. Токен настройки задан в окружении сервера.
      </p>
      <form onSubmit={submit} autoComplete="off" noValidate>
        {error ? (
          <div className="fa-auth-error" role="alert">
            {error}
          </div>
        ) : null}
        <label className="fa-field">
          <span>Email</span>
          <input
            className="fa-input"
            type="email"
            autoComplete="off"
            placeholder="owner@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="fa-field">
          <span>Токен настройки</span>
          <input
            className="fa-input"
            type="password"
            autoComplete="off"
            value={setupToken}
            onChange={(event) => setSetupToken(event.target.value)}
            required
          />
        </label>
        <label className="fa-field">
          <span>Пароль (минимум 12 символов)</span>
          <input
            className="fa-input"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={12}
            required
          />
        </label>
        <div className="fa-small fa-muted" style={{ marginTop: -6, marginBottom: -2 }}>
          Сила пароля: {strength.label}
          <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
            {[0, 1, 2].map((index) => (
              <i
                key={index}
                style={{
                  height: 4,
                  flex: 1,
                  borderRadius: 2,
                  background:
                    index < strength.score
                      ? strength.score === 3
                        ? 'var(--success)'
                        : strength.score === 2
                          ? 'var(--cobalt)'
                          : '#c9871a'
                      : 'var(--line-strong)',
                }}
              />
            ))}
          </div>
        </div>
        <label className="fa-field">
          <span>Повторите пароль</span>
          <input
            className="fa-input"
            type="password"
            autoComplete="off"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            minLength={12}
            required
          />
        </label>
        <button className="fa-btn primary submit" type="submit" disabled={loading}>
          {loading ? 'Создаём…' : 'Создать владельца'}
        </button>
      </form>
      <div className="fa-auth-links">
        <span>Уже есть кабинет?</span>
        <Link to="/login">Войти</Link>
      </div>
      <div className="fa-auth-hint">
        После создания владельца вы получите коды восстановления и подключите 2FA. Пароль — не
        короче 12 символов.
      </div>
    </>
  );
}
