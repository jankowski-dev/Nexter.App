import { apiPost } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { recoveryCodesResponseSchema } from '@nexter/contracts';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';

export function ResetPasswordPage() {
  const [email, setEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newCodes, setNewCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }
    setLoading(true);

    try {
      const result = await apiPost(
        '/api/v1/auth/password/reset',
        { email, recoveryCode, newPassword },
        recoveryCodesResponseSchema,
      );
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
        <div className="eyebrow">Сброс пароля</div>
        <h2>Пароль обновлён</h2>
        <p className="sub">Сохраните новые коды восстановления. Старые коды больше не действуют.</p>
        <div className="fa-recovery-grid">
          {newCodes.map((code) => (
            <code key={code}>{code}</code>
          ))}
        </div>
        <Link
          to="/login"
          className="fa-btn primary submit"
          style={{ display: 'flex', width: '100%' }}
        >
          Войти
        </Link>
        <div className="fa-auth-hint">
          Новые коды восстановления показываются один раз. Храните их офлайн.
        </div>
      </>
    );
  }

  return (
    <>
      <div className="eyebrow">Сброс пароля</div>
      <h2>Новый пароль</h2>
      <p className="sub">
        Подтвердите личность резервным кодом и задайте новый пароль. Email используется только как
        логин.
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
          <span>Код восстановления</span>
          <input
            className="fa-input"
            autoComplete="off"
            placeholder="XXXX-XXXX"
            value={recoveryCode}
            onChange={(event) => setRecoveryCode(event.target.value)}
            required
          />
        </label>
        <label className="fa-field">
          <span>Новый пароль (минимум 12 символов)</span>
          <input
            className="fa-input"
            type="password"
            autoComplete="off"
            placeholder="не менее 12 символов"
            minLength={12}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </label>
        <label className="fa-field">
          <span>Повторите пароль</span>
          <input
            className="fa-input"
            type="password"
            autoComplete="off"
            placeholder="ещё раз"
            minLength={12}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </label>
        <button className="fa-btn primary submit" type="submit" disabled={loading}>
          {loading ? 'Меняем…' : 'Сохранить пароль'}
        </button>
      </form>
      <div className="fa-auth-links">
        <Link to="/login">Назад ко входу</Link>
        <Link to="/recovery">Резервный код</Link>
      </div>
      <div className="fa-auth-hint">
        После сброса старые коды восстановления перестанут действовать — сохраните новые.
      </div>
    </>
  );
}
