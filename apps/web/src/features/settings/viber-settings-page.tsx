import { fetchViberNotifications, fetchViberStatus, sendViberTest } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import type { Settings, ViberFrequency, ViberNotificationStatus } from '@nexter/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import {
  SetRow,
  SignalError,
  SignalIcon,
  SignalLoading,
  SignalSaveBar,
  SignalSwitch,
} from './signal-settings-ui';
import { useSettings, useUpdateSettings } from './use-settings';

const frequencyLabels: Record<ViberFrequency, string> = {
  instant: 'Сразу',
  hourly: 'Раз в час',
  daily: 'Раз в день',
};

const statusLabels: Record<ViberNotificationStatus, string> = {
  pending: 'В очереди',
  sent: 'Доставлено',
  failed: 'Ошибка',
};

export function ViberSettingsPage() {
  const settings = useSettings();

  if (settings.isPending) {
    return (
      <>
        <h2>ViberBot</h2>
        <SignalLoading label="Загружаю настройки ViberBot…" />
      </>
    );
  }
  if (settings.isError) {
    const message = toRussianError(settings.error, 'Не удалось загрузить настройки ViberBot');
    return (
      <>
        <h2>ViberBot</h2>
        <SignalError message={message} onRetry={() => void settings.refetch()} />
      </>
    );
  }

  return <ViberForm settings={settings.data} />;
}

function ViberForm({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const status = useQuery({
    queryKey: ['viber-status'],
    queryFn: fetchViberStatus,
    refetchInterval: 15_000,
  });
  const deliveries = useQuery({
    queryKey: ['viber-notifications'],
    queryFn: () => fetchViberNotifications(10),
    refetchInterval: 15_000,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const test = useMutation({
    mutationFn: sendViberTest,
    onSuccess: async () => {
      setError(null);
      setNotice('Тестовое сообщение поставлено в очередь. Бот отправит его при следующем опросе.');
      await Promise.all([status.refetch(), deliveries.refetch()]);
    },
    onError: (err) => {
      setNotice(null);
      setError(toRussianError(err, 'Не удалось поставить тест в очередь'));
    },
  });
  const [values, setValues] = useState({
    viberNotificationsEnabled: settings.viberNotificationsEnabled,
    viberTradeClosedEnabled: settings.viberTradeClosedEnabled,
    viberBotStoppedEnabled: settings.viberBotStoppedEnabled,
    viberCapitalChangeEnabled: settings.viberCapitalChangeEnabled,
    viberFrequency: settings.viberFrequency,
    viberDigestTime: settings.viberDigestTime,
  });

  const save = () =>
    update.mutate({
      viberNotificationsEnabled: values.viberNotificationsEnabled,
      viberTradeClosedEnabled: values.viberTradeClosedEnabled,
      viberBotStoppedEnabled: values.viberBotStoppedEnabled,
      viberCapitalChangeEnabled: values.viberCapitalChangeEnabled,
      viberFrequency: values.viberFrequency,
      viberDigestTime: values.viberDigestTime,
    });

  return (
    <>
      <h2>ViberBot</h2>
      {notice ? (
        <div className="fa-inline-note" style={{ marginBottom: 10 }}>
          <SignalIcon name="check" size={14} />
          <span>{notice}</span>
        </div>
      ) : null}
      {error ? (
        <div className="fa-inline-note warn" role="alert" style={{ marginBottom: 10 }}>
          <SignalIcon name="info" size={14} />
          <span>{error}</span>
        </div>
      ) : null}
      {status.isError ? (
        <div style={{ marginBottom: 10 }}>
          <SignalError
            message={toRussianError(status.error, 'Не удалось загрузить статус ViberBot')}
            onRetry={() => void status.refetch()}
          />
        </div>
      ) : null}

      <SetRow
        noBorder
        title="Подключение"
        desc="Секреты Viber хранятся только в сервисе Nexter.Bot."
      >
        <span className={`fa-badge ${status.data?.configured ? 'pos' : 'neutral'}`}>
          {status.data?.configured ? 'Настроен' : 'Не настроен'}
        </span>
      </SetRow>
      <SetRow
        title="Очередь доставки"
        desc={`Доставлено за 24 ч: ${status.data?.sent24h ?? 0} · ошибок: ${status.data?.failed24h ?? 0} · последняя доставка: ${
          status.data?.lastSentAt ? formatDateTime(status.data.lastSentAt) : 'пока нет'
        }`}
      >
        <span className="fa-badge neutral">
          {status.isPending ? '—' : `${status.data?.pending ?? 0} в очереди`}
        </span>
        {status.data?.lastError ? (
          <span className="fa-small" style={{ color: 'var(--danger)' }}>
            {status.data.lastError}
          </span>
        ) : null}
      </SetRow>

      <SetRow
        title="Уведомления о сделках"
        desc="Главный переключатель канала. In-app уведомления настраиваются отдельно."
      >
        <SignalSwitch
          checked={values.viberNotificationsEnabled}
          label="Отправлять уведомления в Viber"
          onChange={(checked) =>
            setValues((current) => ({ ...current, viberNotificationsEnabled: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Закрытие сделок"
        desc="Ручные и ончейн-закрытия, а также автоматические продажи роботов. В сообщении будет PL."
      >
        <SignalSwitch
          checked={values.viberTradeClosedEnabled}
          label="Закрытие сделок"
          onChange={(checked) =>
            setValues((current) => ({ ...current, viberTradeClosedEnabled: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Остановка робота"
        desc="Ошибка стратегии, некорректные параметры или остановка владельцем."
      >
        <SignalSwitch
          checked={values.viberBotStoppedEnabled}
          label="Остановка робота"
          onChange={(checked) =>
            setValues((current) => ({ ...current, viberBotStoppedEnabled: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Алерты по капиталу"
        desc="Сообщение при изменении дневного капитала на 5%. Нужен главный переключатель Viber."
      >
        <SignalSwitch
          checked={values.viberCapitalChangeEnabled}
          label="Изменение капитала"
          onChange={(checked) =>
            setValues((current) => ({ ...current, viberCapitalChangeEnabled: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Частота отправки"
        desc="«Раз в час» и «Раз в день» собирают события в одну сводку."
      >
        <select
          className="fa-select"
          aria-label="Частота отправки"
          value={values.viberFrequency}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              viberFrequency: event.target.value as ViberFrequency,
            }))
          }
        >
          {(Object.keys(frequencyLabels) as ViberFrequency[]).map((value) => (
            <option key={value} value={value}>
              {frequencyLabels[value]}
            </option>
          ))}
        </select>
      </SetRow>
      <SetRow title="Время дневной сводки" desc="Формат HH:MM, часовой пояс из «Общих настроек».">
        <input
          className="fa-input"
          style={{ width: 110 }}
          type="time"
          aria-label="Время дневной сводки"
          value={values.viberDigestTime}
          disabled={values.viberFrequency !== 'daily'}
          onChange={(event) =>
            setValues((current) => ({ ...current, viberDigestTime: event.target.value }))
          }
        />
      </SetRow>
      <SetRow
        title="Проверка связи"
        desc="Тестовое сообщение проходит через общую очередь и не требует отдельного вебхука."
      >
        <button
          type="button"
          className="fa-btn sm"
          onClick={() => test.mutate()}
          disabled={test.isPending || !status.data?.configured}
        >
          <SignalIcon name="bell" size={12} />
          {test.isPending ? 'Отправляю…' : 'Отправить тест'}
        </button>
      </SetRow>

      <SignalSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={
          update.isError ? toRussianError(update.error, 'Не удалось сохранить настройки') : null
        }
        onSave={save}
      />

      <div className="fa-card tight" style={{ marginTop: 12, background: 'var(--surface-soft)' }}>
        <div className="fa-small fa-muted" style={{ marginBottom: 6 }}>
          Последние доставки · последние 10 сообщений очереди
        </div>
        {deliveries.isPending ? <SignalLoading label="Загружаю доставки…" /> : null}
        {deliveries.isError ? (
          <SignalError
            message={toRussianError(deliveries.error, 'Не удалось загрузить доставки')}
            onRetry={() => void deliveries.refetch()}
          />
        ) : null}
        {deliveries.data && deliveries.data.data.length === 0 ? (
          <div className="fa-small fa-muted">Доставок пока нет.</div>
        ) : null}
        {deliveries.data && deliveries.data.data.length > 0 ? (
          <div className="fa-list" style={{ background: 'var(--surface)' }}>
            {deliveries.data.data.map((item) => (
              <div className="fa-list-row" key={item.id} style={{ alignItems: 'flex-start' }}>
                <span
                  className={`fa-ic-square ${
                    item.status === 'failed' ? 'rose' : item.status === 'sent' ? 'mint' : 'ice'
                  }`}
                >
                  <SignalIcon name="bell" size={14} />
                </span>
                <span className="fa-list-main">
                  <b>{item.title}</b>
                  <small>
                    {item.body} · {formatDateTime(item.createdAt)}
                    {item.sentAt ? ` · отправлено ${formatDateTime(item.sentAt)}` : ''}
                    {item.error ? ` · ${item.error}` : ''}
                  </small>
                </span>
                <span
                  className={`fa-badge ${
                    item.status === 'sent' ? 'pos' : item.status === 'pending' ? 'warn' : 'neg'
                  }`}
                >
                  {statusLabels[item.status]}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <SetRow title="Связанные настройки" desc="Напоминания, аудио и in-app уведомления.">
        <Link to="/settings/tasks" className="fa-btn sm">
          Напоминания о задачах
        </Link>
        <Link to="/settings/ai" className="fa-btn sm">
          Аудиозаметки и ИИ
        </Link>
        <Link to="/settings/notifications" className="fa-btn sm">
          In-app уведомления
        </Link>
      </SetRow>
    </>
  );
}
