import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { toRussianError } from '@/lib/error-messages';
import {
  idleLockOptions,
  readIdleLockMinutes,
  subscribeUiPreference,
  writeIdleLockMinutes,
} from '@/lib/ui-preferences';
import { useAppLock } from '@/lib/app-lock';
import { useConfirm } from '@/lib/confirm';
import { useSettingsV3Sessions } from '@/features/settings/settings-v3-data';
import type { SessionSummary } from '@nexter/contracts';
import { useEffect, useState } from 'react';
import { useSettingsV3 } from '../settings-context';
import type { SettingsV3GroupId } from '../settings-model';
import { SettingsV3Icon } from '../settings-icons';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Field,
  SettingsV3Loading,
  SettingsV3Status,
} from '../settings-ui';
import { groupOf } from './section-helpers';

export interface AccessPasswordState {
  current: string;
  next: string;
  pending: boolean;
  message: string | null;
  error: string | null;
  onCurrentChange: (value: string) => void;
  onNextChange: (value: string) => void;
  onSubmit: () => void;
}

export interface AccessRecoveryState {
  password: string;
  pending: boolean;
  error: string | null;
  codes: readonly string[];
  onPasswordChange: (value: string) => void;
  onSubmit: () => void;
}

export interface AccessSectionViewProps {
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
  hasPin: boolean;
  idleMinutes: number;
  onIdleMinutesChange: (minutes: number) => void;
  onOpenPinSetup: () => void;
  onLock: () => void;
  onRemovePin: () => void;
  password: AccessPasswordState;
  recovery: AccessRecoveryState;
  sessions: readonly SessionSummary[] | undefined;
  sessionsPending: boolean;
  sessionsError: string | null;
  onRetrySessions: () => void;
  onRevokeSession: (id: string) => void;
  revoking: boolean;
  revokeError: string | null;
}

export function AccessSectionView({
  openGroups,
  onToggleGroup,
  hasPin,
  idleMinutes,
  onIdleMinutesChange,
  onOpenPinSetup,
  onLock,
  onRemovePin,
  password,
  recovery,
  sessions,
  sessionsPending,
  sessionsError,
  onRetrySessions,
  onRevokeSession,
  revoking,
  revokeError,
}: AccessSectionViewProps) {
  const passwordGroup = groupOf('access', 'password');
  const lockGroup = groupOf('access', 'lock');
  const sessionsGroup = groupOf('access', 'sessions');
  const autolockField = lockGroup.fields[0]!;

  return (
    <>
      <SettingsV3Band
        group={passwordGroup}
        open={openGroups.has('password')}
        onToggle={() => onToggleGroup('password')}
      >
        <div className="sl-v3-sec-block">
          <div className="sl-v3-sec-title">Смена пароля</div>
          <p className="sl-v3-sec-note">
            Пароль от 12 символов. После смены остальные устройства отзываются.
          </p>
          <form
            className="sl-v3-sec-form"
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              password.onSubmit();
            }}
          >
            <label className="sl-v3-field-stack">
              <span>Текущий пароль</span>
              <Input
                className="ui-input"
                type="password"
                autoComplete="off"
                aria-label="Текущий пароль"
                required
                value={password.current}
                onChange={(event) => password.onCurrentChange(event.target.value)}
              />
            </label>
            <label className="sl-v3-field-stack">
              <span>Новый пароль (минимум 12 символов)</span>
              <Input
                className="ui-input"
                type="password"
                autoComplete="off"
                minLength={12}
                aria-label="Новый пароль (минимум 12 символов)"
                required
                value={password.next}
                onChange={(event) => password.onNextChange(event.target.value)}
              />
            </label>
            <Button
              type="submit"
              variant="secondary"
              disabled={password.pending}
              aria-busy={password.pending ? true : undefined}
            >
              <SettingsV3Icon name="key" size={14} />
              Изменить пароль
            </Button>
          </form>
          {password.message ? (
            <SettingsV3Status tone="success">{password.message}</SettingsV3Status>
          ) : null}
          {password.error ? (
            <SettingsV3Status tone="error">{password.error}</SettingsV3Status>
          ) : null}
        </div>
        <div className="sl-v3-sec-block">
          <div className="sl-v3-sec-title">Резервные коды</div>
          <p className="sl-v3-sec-note">
            Одноразовые коды восстановления доступа. Новые коды отменяют старые.
          </p>
          <form
            className="sl-v3-inline-form"
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              recovery.onSubmit();
            }}
          >
            <label className="sl-v3-field-stack">
              <span>Пароль для новых кодов</span>
              <Input
                className="ui-input"
                type="password"
                autoComplete="off"
                aria-label="Пароль для новых кодов"
                required
                value={recovery.password}
                onChange={(event) => recovery.onPasswordChange(event.target.value)}
              />
            </label>
            <Button
              type="submit"
              variant="secondary"
              disabled={recovery.pending}
              aria-busy={recovery.pending ? true : undefined}
            >
              <SettingsV3Icon name="shieldCheck" size={14} />
              Сгенерировать новые коды
            </Button>
          </form>
          {recovery.error ? (
            <SettingsV3Status tone="error">{recovery.error}</SettingsV3Status>
          ) : null}
          {recovery.codes.length > 0 ? (
            <>
              <div className="sl-v3-recovery-caption">
                Новые коды восстановления · сохраните их, старые больше не действуют
              </div>
              <div className="sl-v3-code-grid">
                {recovery.codes.map((code) => (
                  <code key={code}>{code}</code>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </SettingsV3Band>

      <SettingsV3Band
        group={lockGroup}
        open={openGroups.has('lock')}
        onToggle={() => onToggleGroup('lock')}
      >
        <div className="sl-v3-fields">
          <SettingsV3Field
            id="autolock"
            label={autolockField.label}
            help={autolockField.desc}
            className="sl-v3-field--first sl-v3-field--last"
          >
            <SelectMenu
              value={String(idleMinutes)}
              options={idleLockOptions.map((option) => ({
                value: String(option.value),
                label: option.label,
              }))}
              ariaLabel={autolockField.ariaLabel ?? autolockField.label}
              disabled={!hasPin}
              onChange={(value) => onIdleMinutesChange(Number(value))}
            />
          </SettingsV3Field>
          <SettingsV3Field
            label="PIN-блокировка"
            help="Быстрая блокировка по Shift+L; PIN-код на устройстве."
            className="sl-v3-field--first sl-v3-field--last sl-v3-field--pin"
            controlClassName="sl-v3-field-ctl--inline"
          >
            <span className="sl-v3-inline-actions">
              {hasPin ? (
                <>
                  <Button variant="secondary" onClick={onOpenPinSetup}>
                    <SettingsV3Icon name="lock" size={14} />
                    Изменить код
                  </Button>
                  <Button variant="secondary" onClick={onLock}>
                    <SettingsV3Icon name="shieldCheck" size={14} />
                    Заблокировать
                  </Button>
                  <Button variant="secondary" className="sl-v3-btn-danger" onClick={onRemovePin}>
                    <SettingsV3Icon name="x" size={14} />
                    Удалить код
                  </Button>
                </>
              ) : (
                <Button variant="primary" onClick={onOpenPinSetup}>
                  <SettingsV3Icon name="lock" size={14} />
                  Установить код
                </Button>
              )}
            </span>
          </SettingsV3Field>
        </div>
      </SettingsV3Band>

      <SettingsV3Band
        group={sessionsGroup}
        open={openGroups.has('sessions')}
        onToggle={() => onToggleGroup('sessions')}
      >
        {sessionsPending ? <SettingsV3Loading label="Загружаю сессии…" /> : null}
        {sessionsError ? (
          <SettingsV3Error message={sessionsError} onRetry={onRetrySessions} />
        ) : null}
        {!sessionsPending && !sessionsError && sessions && sessions.length === 0 ? (
          <div className="sl-v3-empty">Сессий нет</div>
        ) : null}
        {!sessionsPending && !sessionsError && sessions && sessions.length > 0 ? (
          <div className="sl-v3-sessions">
            {sessions.map((session) => (
              <div className="sl-v3-session" key={session.id}>
                <span className="sl-v3-session-ico">
                  <SettingsV3Icon name={session.current ? 'laptop' : 'monitor'} size={16} />
                </span>
                <span className="sl-v3-session-copy">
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
                <span className="sl-v3-session-end">
                  {session.current ? (
                    <span className="sl-v3-badge">Текущая</span>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={revoking}
                      onClick={() => onRevokeSession(session.id)}
                    >
                      Отозвать
                    </Button>
                  )}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {revokeError ? <SettingsV3Status tone="error">{revokeError}</SettingsV3Status> : null}
      </SettingsV3Band>
    </>
  );
}

export function AccessSection() {
  const {
    sessions: sessionsQuery,
    changePassword,
    regenerateRecoveryCodes,
    revokeSession,
  } = useSettingsV3Sessions();
  const appLock = useAppLock();
  const confirm = useConfirm();
  const { openGroups, toggleGroup } = useSettingsV3();
  const [idleMinutes, setIdleMinutes] = useState(() => readIdleLockMinutes());
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  useEffect(
    () =>
      subscribeUiPreference('nexter-idle-lock-minutes', () =>
        setIdleMinutes(readIdleLockMinutes()),
      ),
    [],
  );

  async function submitPassword(): Promise<void> {
    setPasswordMessage(null);
    setPasswordError(null);
    try {
      await changePassword.mutateAsync({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage(
        'Пароль изменён. Текущая сессия обновлена, остальные устройства отозваны.',
      );
    } catch (err) {
      setPasswordError(toRussianError(err, 'Не удалось изменить пароль.'));
    }
  }

  async function submitRecovery(): Promise<void> {
    setRecoveryError(null);
    try {
      const result = await regenerateRecoveryCodes.mutateAsync({ password: recoveryPassword });
      setRecoveryPassword('');
      setRecoveryCodes(result.recoveryCodes);
    } catch (err) {
      setRecoveryError(toRussianError(err, 'Не удалось перегенерировать коды восстановления.'));
    }
  }

  async function handleRevoke(id: string): Promise<void> {
    setRevokeError(null);
    try {
      await revokeSession.mutateAsync(id);
    } catch (err) {
      setRevokeError(toRussianError(err, 'Не удалось отозвать сессию.'));
    }
  }

  async function handleRemovePin(): Promise<void> {
    const confirmed = await confirm({
      title: 'Удалить код блокировки?',
      description:
        'Приложение больше не будет блокироваться этим кодом. Пароль и 2FA продолжат защищать вход.',
      confirmLabel: 'Удалить код',
      variant: 'danger',
    });
    if (confirmed) appLock.removePin();
  }

  return (
    <AccessSectionView
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
      hasPin={appLock.hasPin}
      idleMinutes={idleMinutes}
      onIdleMinutesChange={(minutes) => {
        writeIdleLockMinutes(minutes);
        setIdleMinutes(minutes);
      }}
      onOpenPinSetup={appLock.openSetup}
      onLock={appLock.lock}
      onRemovePin={() => void handleRemovePin()}
      password={{
        current: currentPassword,
        next: newPassword,
        pending: changePassword.isPending,
        message: passwordMessage,
        error: passwordError,
        onCurrentChange: setCurrentPassword,
        onNextChange: setNewPassword,
        onSubmit: () => void submitPassword(),
      }}
      recovery={{
        password: recoveryPassword,
        pending: regenerateRecoveryCodes.isPending,
        error: recoveryError,
        codes: recoveryCodes,
        onPasswordChange: setRecoveryPassword,
        onSubmit: () => void submitRecovery(),
      }}
      sessions={sessionsQuery.data?.sessions}
      sessionsPending={sessionsQuery.isPending}
      sessionsError={
        sessionsQuery.isError
          ? toRussianError(sessionsQuery.error, 'Не удалось загрузить сессии.')
          : null
      }
      onRetrySessions={() => void sessionsQuery.refetch()}
      onRevokeSession={(id) => void handleRevoke(id)}
      revoking={revokeSession.isPending}
      revokeError={revokeError}
    />
  );
}
