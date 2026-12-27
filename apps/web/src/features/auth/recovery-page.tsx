import { apiPost } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { twoFactorVerifyResponseSchema } from '@nexter/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';

export function RecoveryPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await apiPost('/api/v1/auth/recovery/verify', { code }, twoFactorVerifyResponseSchema);
      await navigate({ to: '/dashboard' });
    } catch (requestError) {
      setError(toRussianError(requestError, 'Не удалось использовать код восстановления.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="eyebrow">Восстановление доступа</div>
      <h2>Резервный код</h2>
      <p className="sub">
        Используйте один из сохранённых резервных кодов. Каждый код одноразовый.
      </p>
      <form onSubmit={submit} autoComplete="off" noValidate>
        {error ? (
          <div className="fa-auth-error" role="alert">
            {error}
          </div>
        ) : null}
        <label className="fa-field">
          <span>Резервный код</span>
          <input
            className="fa-input"
            autoComplete="off"
            placeholder="XXXX-XXXX"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
          />
        </label>
        <button className="fa-btn primary submit" type="submit" disabled={loading}>
          {loading ? 'Проверяем…' : 'Восстановить доступ'}
        </button>
      </form>
      <div className="fa-auth-links">
        <Link to="/login">Назад ко входу</Link>
        <Link to="/reset-password">Сбросить пароль</Link>
      </div>
      <div className="fa-auth-hint">
        Резервный код используется один раз. После входа сгенерируйте новые коды в Настройках →
        Безопасность.
      </div>
    </>
  );
}
