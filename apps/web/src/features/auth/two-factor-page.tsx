import { apiPost } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { twoFactorVerifyResponseSchema } from '@nexter/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuthVisual } from './auth-visual';

export function TwoFactorPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const visual = useAuthVisual();

  useEffect(() => {
    visual.reset();
    // Reset the shared logo state when the 2FA screen mounts.
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await apiPost('/api/v1/auth/2fa/verify', { code }, twoFactorVerifyResponseSchema);
      visual.setState('ok');
      visual.setLit(8);
      await new Promise((resolve) => window.setTimeout(resolve, 280));
      await navigate({ to: '/dashboard' });
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось подтвердить код.'));
      visual.setState('error');
      visual.setLit(0);
      window.setTimeout(() => {
        visual.setState('idle');
        visual.setLit(Math.min(8, Math.ceil((code.length / 6) * 8)));
      }, 650);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="eyebrow">Два фактора</div>
      <h2>Код подтверждения</h2>
      <p className="sub">
        Введите 6-значный код из приложения-аутентификатора. Код обновляется каждые 30 секунд.
      </p>
      <form onSubmit={submit} autoComplete="off" noValidate>
        {error ? (
          <div className="fa-auth-error" role="alert">
            {error}
          </div>
        ) : null}
        <label className="fa-field">
          <span>Код из приложения</span>
          <div className="fa-auth-code" style={{ display: 'block' }}>
            <input
              className="fa-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="off"
              placeholder="••••••"
              value={code}
              onChange={(event) => {
                const next = event.target.value.replace(/\D/g, '');
                setCode(next);
                visual.setLit(Math.min(8, Math.ceil((next.length / 6) * 8)));
                if (visual.state === 'error') visual.setState('idle');
              }}
              required
            />
          </div>
        </label>
        <button className="fa-btn primary submit" type="submit" disabled={loading}>
          {loading ? 'Проверяем…' : 'Подтвердить'}
        </button>
      </form>
      <div className="fa-auth-links">
        <span>Код действует 30 секунд</span>
        <Link to="/login">Назад ко входу</Link>
      </div>
      <div className="fa-auth-links">
        <span>Нет доступа к приложению?</span>
        <Link to="/recovery">Использовать резервный код</Link>
      </div>
      <div className="fa-auth-hint">
        Если код не подходит, проверьте время на устройстве или воспользуйтесь резервным кодом.
      </div>
    </>
  );
}
