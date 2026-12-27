import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFetch, apiPost } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { FormError } from './form-helpers';
import { authStatusResponseSchema, loginResponseSchema } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuthVisual } from './auth-visual';

export function LoginPage() {
  const navigate = useNavigate();
  const signal = useSignalDesign();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);
  const visual = useAuthVisual();

  useEffect(() => {
    visual.reset();
    // Reset the shared logo state when the login screen mounts.
  }, []);

  const status = useQuery({
    queryKey: ['auth-status'],
    queryFn: () => apiFetch('/api/v1/auth/status', {}, authStatusResponseSchema),
    retry: false,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await apiPost('/api/v1/auth/login', { email, password }, loginResponseSchema);
      visual.setState('ok');
      visual.setLit(8);
      await new Promise((resolve) => window.setTimeout(resolve, 280));

      if (result.requires2fa) {
        await navigate({ to: '/2fa' });
      } else if (result.requires2faSetup) {
        await navigate({ to: '/setup-2fa' });
      } else {
        await navigate({ to: '/dashboard' });
      }
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось войти. Попробуйте ещё раз.'));
      visual.setState('error');
      visual.setLit(0);
      setShake(true);
      window.setTimeout(() => {
        setShake(false);
        visual.setState('idle');
        visual.setLit(password.length);
      }, 650);
    } finally {
      setLoading(false);
    }
  }

  if (signal) {
    return (
      <>
        <div className="eyebrow">Личный кабинет</div>
        <h2>Вход в Nexter</h2>
        <p className="sub">Введите данные владельца, чтобы продолжить.</p>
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
            <span>Пароль</span>
            <span className="pw-wrap">
              <input
                className="fa-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="off"
                placeholder="••••••••"
                value={password}
                onChange={(event) => {
                  const next = event.target.value;
                  setPassword(next);
                  visual.setLit(next.length);
                  if (visual.state === 'error') visual.setState('idle');
                }}
                required
              />
              <button type="button" onClick={() => setShowPassword((current) => !current)}>
                {showPassword ? 'Скрыть' : 'Показать'}
              </button>
            </span>
          </label>
          <button className="fa-btn primary submit" type="submit" disabled={loading}>
            {loading ? 'Проверяем…' : 'Войти'}
          </button>
        </form>
        <div className="fa-auth-links">
          <Link to="/reset-password">Забыли пароль?</Link>
          <Link to="/recovery">Резервный код</Link>
        </div>
        <div className="fa-auth-links">
          <span>Первый запуск?</span>
          <Link to="/setup">Создать кабинет</Link>
        </div>
        <div className="fa-auth-hint">
          Доступ только для владельца кабинета. После входа может потребоваться код двухфакторной
          аутентификации; при утере устройства используйте резервный код.
        </div>
      </>
    );
  }

  return (
    <div className="space-y-5">
      {error ? <FormError>{error}</FormError> : null}

      <form
        className={`space-y-4 ${shake ? 'auth-shake' : ''}`}
        onSubmit={submit}
        autoComplete="off"
      >
        <label>
          <Input
            type="email"
            autoComplete="off"
            aria-label="Email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <label>
          <Input
            type="password"
            autoComplete="off"
            aria-label="Пароль"
            placeholder="••••••••"
            value={password}
            onChange={(event) => {
              const next = event.target.value;
              setPassword(next);
              visual.setLit(next.length);
              if (visual.state === 'error') visual.setState('idle');
            }}
            required
          />
        </label>

        <Button className="w-full" type="submit" disabled={loading}>
          {loading ? 'Проверяем…' : 'Войти'}
        </Button>
      </form>

      {status.data && !status.data.initialized ? (
        <div className="text-center text-sm">
          <Link className="text-emerald-700 hover:text-emerald-800" to="/setup">
            Первый запуск
          </Link>
        </div>
      ) : null}
    </div>
  );
}
