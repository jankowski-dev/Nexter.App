import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiDelete, apiFetch, apiPost, fetchMe } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { useAppLock } from '@/lib/app-lock';
import { useConfirm } from '@/lib/confirm';
import {
  idleLockOptions,
  readIdleLockMinutes,
  subscribeUiPreference,
  writeIdleLockMinutes,
} from '@/lib/ui-preferences';
import { Field, FormError, FormSuccess } from '@/features/auth/form-helpers';
import {
  recoveryCodesResponseSchema,
  sessionsResponseSchema,
  type SessionSummary,
} from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { LockSettingsCard } from './lock-settings-card';
import { SetRow, SignalError, SignalIcon, SignalLoading, SignalNote } from './signal-settings-ui';

export function SecuritySettingsPage() {
  const queryClient = useQueryClient();
  const signal = useSignalDesign();
  const appLock = useAppLock();
  const confirm = useConfirm();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [idleMinutes, setIdleMinutes] = useState(() => readIdleLockMinutes());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [newCodes, setNewCodes] = useState<string[]>([]);

  useEffect(
    () =>
      subscribeUiPreference('nexter-idle-lock-minutes', () =>
        setIdleMinutes(readIdleLockMinutes()),
      ),
    [],
  );

  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiFetch('/api/v1/auth/sessions', {}, sessionsResponseSchema),
  });

  const changePassword = useMutation({
    mutationFn: () => apiPost('/api/v1/auth/password', { currentPassword, newPassword }),
    onSuccess: async () => {
      setCurrentPassword('');
      setNewPassword('');
      setError('');
      setMessage('Пароль изменён. Текущая сессия обновлена, остальные устройства отозваны.');
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (requestError) => {
      setMessage('');
      setError(toRussianError(requestError, 'Не удалось изменить пароль.'));
    },
  });

  const regenerateCodes = useMutation({
    mutationFn: () =>
      apiPost(
        '/api/v1/auth/recovery-codes',
        { password: recoveryPassword },
        recoveryCodesResponseSchema,
      ),
    onSuccess: (result) => {
      setRecoveryPassword('');
      setError('');
      setMessage('');
      setNewCodes(result.recoveryCodes);
    },
    onError: (requestError) => {
      setError(toRussianError(requestError, 'Не удалось перегенерировать коды восстановления.'));
    },
  });

  const revokeSession = useMutation({
    mutationFn: (session: SessionSummary) => apiDelete(`/api/v1/auth/sessions/${session.id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (requestError) => {
      setError(toRussianError(requestError, 'Не удалось отозвать сессию.'));
    },
  });

  function submitPassword(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    changePassword.mutate();
  }

  function submitRecoveryCodes(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    regenerateCodes.mutate();
  }

  if (signal) {
    const twoFaEnabled = me.data?.user.totpEnabled ?? false;
    return (
      <>
        <h2>Безопасность</h2>
        {message ? (
          <div className="fa-inline-note" style={{ marginBottom: 10 }}>
            <SignalIcon name="check" size={14} />
            <span>{message}</span>
          </div>
        ) : null}
        {error ? (
          <div className="fa-inline-note warn" role="alert" style={{ marginBottom: 10 }}>
            <SignalIcon name="info" size={14} />
            <span>{error}</span>
          </div>
        ) : null}

        <SetRow
          title="Двухфакторная аутентификация"
          desc="TOTP-код при входе и подтверждении чувствительных действий"
        >
          <span className={`fa-badge ${twoFaEnabled ? 'pos' : 'neutral'}`}>
            {twoFaEnabled ? 'Включена' : 'Выключена'}
          </span>
        </SetRow>

        <SetRow
          title="Резервные коды"
          desc="Одноразовые коды восстановления доступа. Перегенерация отменяет старые коды."
        >
          <button
            type="button"
            className="fa-btn sm"
            onClick={() => setRecoveryOpen((open) => !open)}
          >
            {recoveryOpen ? 'Скрыть форму' : 'Показать форму'}
          </button>
        </SetRow>
        {recoveryOpen ? (
          <div
            className="fa-card tight"
            style={{ margin: '0 0 12px', background: 'var(--surface-soft)' }}
          >
            <form
              onSubmit={submitRecoveryCodes}
              autoComplete="off"
              style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}
            >
              <label className="fa-field" style={{ flex: '1 1 220px' }}>
                <span>Пароль</span>
                <input
                  className="fa-input"
                  type="password"
                  aria-label="Пароль для новых кодов"
                  autoComplete="off"
                  value={recoveryPassword}
                  onChange={(event) => setRecoveryPassword(event.target.value)}
                  required
                />
              </label>
              <button
                type="submit"
                className="fa-btn primary sm"
                disabled={regenerateCodes.isPending}
              >
                {regenerateCodes.isPending ? 'Генерируем…' : 'Сгенерировать новые коды'}
              </button>
            </form>
            {newCodes.length > 0 ? (
              <>
                <div className="fa-small fa-muted" style={{ marginTop: 10 }}>
                  Новые коды восстановления · сохраните их, старые больше не действуют
                </div>
                <div className="fa-recovery-grid">
                  {newCodes.map((code) => (
                    <code key={code}>{code}</code>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
        {!recoveryOpen && newCodes.length > 0 ? (
          <div
            className="fa-card tight"
            style={{ margin: '0 0 12px', background: 'var(--surface-soft)' }}
          >
            <div className="fa-small fa-muted" style={{ marginBottom: 4 }}>
              Новые коды восстановления · сохраните их, старые больше не действуют
            </div>
            <div className="fa-recovery-grid">
              {newCodes.map((code) => (
                <code key={code}>{code}</code>
              ))}
            </div>
          </div>
        ) : null}

        <SetRow title="Автоблокировка" desc="Блокировать приложение после бездействия">
          <select
            className="fa-select"
            aria-label="Таймаут автоблокировки"
            value={String(idleMinutes)}
            disabled={!appLock.hasPin}
            onChange={(event) => {
              const next = Number(event.target.value);
              writeIdleLockMinutes(next);
              setIdleMinutes(next);
            }}
          >
            {idleLockOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </SetRow>

        <SetRow
          title="PIN-блокировка"
          desc="Быстрая блокировка по Shift+L и ввод 6-значного PIN. Код хранится только на этом устройстве."
        >
          <span className={`fa-badge ${appLock.hasPin ? 'pos' : 'neutral'}`}>
            {appLock.hasPin ? 'Код установлен' : 'Код не установлен'}
          </span>
          <button
            type="button"
            className={`fa-btn sm${appLock.hasPin ? '' : ' primary'}`}
            onClick={appLock.openSetup}
          >
            {appLock.hasPin ? 'Изменить код' : 'Установить код'}
          </button>
          {appLock.hasPin ? (
            <>
              <button type="button" className="fa-btn sm" onClick={appLock.lock}>
                Заблокировать
              </button>
              <button
                type="button"
                className="fa-btn sm"
                onClick={async () => {
                  if (
                    await confirm({
                      title: 'Удалить код блокировки?',
                      description:
                        'Приложение больше не будет блокироваться этим кодом. Пароль и 2FA продолжат защищать вход.',
                      confirmLabel: 'Удалить код',
                      variant: 'danger',
                    })
                  ) {
                    appLock.removePin();
                  }
                }}
              >
                Удалить код
              </button>
            </>
          ) : null}
        </SetRow>

        <SetRow
          title="Активные сессии"
          desc="Устройства, на которых открыт Nexter. Отзывайте подозрительные сессии."
        >
          {sessions.data ? (
            <span className="fa-small fa-muted">{sessions.data.sessions.length} сессий</span>
          ) : null}
        </SetRow>
        {sessions.isPending ? <SignalLoading label="Загружаем сессии…" /> : null}
        {sessions.isError ? (
          <SignalError
            message="Не удалось загрузить сессии."
            onRetry={() => void sessions.refetch()}
          />
        ) : null}
        {sessions.data && sessions.data.sessions.length > 0 ? (
          <div className="fa-list" style={{ marginBottom: 12, maxHeight: 300, overflowY: 'auto' }}>
            {sessions.data.sessions.map((session) => (
              <div className="fa-list-row" key={session.id}>
                <span className={`fa-ic-square ${session.current ? 'mint' : 'ice'}`}>
                  <SignalIcon name="wallet" size={14} />
                </span>
                <span className="fa-list-main">
                  <b>
                    {session.current
                      ? 'Текущая сессия'
                      : (session.userAgent ?? 'Неизвестное устройство')}
                  </b>
                  <small>
                    {session.ip ?? 'IP неизвестен'} ·{' '}
                    {session.lastSeenAt
                      ? new Date(session.lastSeenAt).toLocaleString('ru-RU')
                      : 'нет данных'}{' '}
                    · истекает {new Date(session.expiresAt).toLocaleString('ru-RU')}
                  </small>
                </span>
                {!session.current ? (
                  <button
                    type="button"
                    className="fa-btn sm"
                    onClick={() => revokeSession.mutate(session)}
                    disabled={revokeSession.isPending}
                  >
                    Отозвать
                  </button>
                ) : (
                  <span className="fa-badge pos">Текущая</span>
                )}
              </div>
            ))}
          </div>
        ) : null}

        <SetRow
          title="Смена пароля"
          desc="Пароль от 12 символов; остальные устройства отзываются после смены"
        >
          <button
            type="button"
            className="fa-btn sm"
            onClick={() => setPasswordOpen((open) => !open)}
          >
            {passwordOpen ? 'Скрыть форму' : 'Сменить пароль'}
          </button>
        </SetRow>
        {passwordOpen ? (
          <div
            className="fa-card tight"
            style={{ margin: '0 0 12px', background: 'var(--surface-soft)' }}
          >
            <form onSubmit={submitPassword} autoComplete="off">
              <div className="fa-form-grid">
                <label className="fa-field">
                  <span>Текущий пароль</span>
                  <input
                    className="fa-input"
                    type="password"
                    autoComplete="off"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                  />
                </label>
                <label className="fa-field">
                  <span>Новый пароль (минимум 12 символов)</span>
                  <input
                    className="fa-input"
                    type="password"
                    autoComplete="off"
                    minLength={12}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                </label>
              </div>
              <div className="fa-main-action-bar" style={{ marginTop: 9 }}>
                <button
                  type="submit"
                  className="fa-btn primary sm"
                  disabled={changePassword.isPending}
                >
                  {changePassword.isPending ? 'Меняем…' : 'Изменить пароль'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        <SetRow title="Журнал аудита" desc="Все изменения настроек, сделок и справочников.">
          <Link to="/settings/audit" className="fa-btn sm">
            Открыть аудит
          </Link>
        </SetRow>

        <div style={{ marginTop: 8 }}>
          <SignalNote>
            TOTP, резервные коды и аудит входов защищают доступ к кабинету. PIN-код и автоблокировка
            действуют только в этом браузере.
          </SignalNote>
        </div>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Безопасность</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Пароль, коды восстановления и устройства, на которых открыт Nexter.
        </p>
      </div>

      {message ? <FormSuccess>{message}</FormSuccess> : null}
      {error ? <FormError>{error}</FormError> : null}

      {newCodes.length > 0 ? (
        <Card>
          <CardTitle>Новые коды восстановления</CardTitle>
          <CardDescription>Сохраните их. Старые коды больше не действуют.</CardDescription>
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-4 font-mono text-sm">
            {newCodes.map((code) => (
              <span key={code}>{code}</span>
            ))}
          </div>
        </Card>
      ) : null}

      <LockSettingsCard />

      <Card>
        <CardTitle>Смена пароля</CardTitle>
        <form className="mt-4 space-y-4" onSubmit={submitPassword} autoComplete="off">
          <Field label="Текущий пароль">
            <Input
              type="password"
              autoComplete="off"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </Field>
          <Field label="Новый пароль (минимум 12 символов)">
            <Input
              type="password"
              autoComplete="off"
              minLength={12}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
          </Field>
          <Button type="submit" disabled={changePassword.isPending}>
            {changePassword.isPending ? 'Меняем…' : 'Изменить пароль'}
          </Button>
        </form>
      </Card>

      <Card>
        <CardTitle hint="Перегенерация отменит все старые коды. Потребуется пароль.">
          Коды восстановления
        </CardTitle>
        <form className="mt-4 space-y-4" onSubmit={submitRecoveryCodes} autoComplete="off">
          <Field label="Пароль">
            <Input
              type="password"
              autoComplete="off"
              value={recoveryPassword}
              onChange={(event) => setRecoveryPassword(event.target.value)}
              required
            />
          </Field>
          <Button type="submit" variant="secondary" disabled={regenerateCodes.isPending}>
            {regenerateCodes.isPending ? 'Генерируем…' : 'Сгенерировать новые коды'}
          </Button>
        </form>
      </Card>

      <Card>
        <CardTitle hint="Если устройство потеряно или вызывает сомнения — отзовите его сессию.">
          Активные сессии
        </CardTitle>
        <div className="mt-4 space-y-2">
          {sessions.data?.sessions.map((session) => (
            <div
              key={session.id}
              className="flex flex-col gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="truncate text-zinc-700">
                  {session.current
                    ? 'Текущая сессия'
                    : (session.userAgent ?? 'Неизвестное устройство')}
                </div>
                <div className="text-xs text-zinc-500">
                  {session.ip ?? 'IP неизвестен'} ·{' '}
                  {session.lastSeenAt
                    ? new Date(session.lastSeenAt).toLocaleString()
                    : 'нет данных'}
                </div>
                <div className="text-xs text-zinc-500">
                  Истекает: {new Date(session.expiresAt).toLocaleString()}
                </div>
              </div>
              {!session.current ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => revokeSession.mutate(session)}
                  disabled={revokeSession.isPending}
                >
                  Отозвать
                </Button>
              ) : null}
            </div>
          ))}
          {sessions.isPending ? (
            <div className="text-sm text-zinc-500">Загружаем сессии…</div>
          ) : null}
          {sessions.isError ? (
            <div className="text-sm text-red-700">Не удалось загрузить сессии.</div>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardTitle hint="Все изменения настроек, сделок и справочников.">Журнал аудита</CardTitle>
        <Button variant="secondary" className="mt-3" asChild>
          <Link to="/settings/audit">Открыть аудит</Link>
        </Button>
      </Card>
    </div>
  );
}
