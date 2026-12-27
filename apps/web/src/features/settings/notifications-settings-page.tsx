import { toRussianError } from '@/lib/error-messages';
import type { Settings } from '@nexter/contracts';
import { useState } from 'react';
import { useSettings, useUpdateSettings } from './use-settings';
import {
  SetRow,
  SignalError,
  SignalLoading,
  SignalSaveBar,
  SignalSwitch,
} from './signal-settings-ui';

export function NotificationsSettingsPage() {
  const settings = useSettings();

  if (settings.isPending) {
    return (
      <>
        <h2>Уведомления</h2>
        <SignalLoading label="Загружаю настройки уведомлений…" />
      </>
    );
  }
  if (settings.isError) {
    const message = toRussianError(settings.error, 'Не удалось загрузить настройки уведомлений');
    return (
      <>
        <h2>Уведомления</h2>
        <SignalError message={message} onRetry={() => void settings.refetch()} />
      </>
    );
  }

  return <NotificationsForm settings={settings.data} />;
}

function NotificationsForm({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const [values, setValues] = useState({
    notifyBotStopped: settings.notifyBotStopped,
    notifyPositionsClosed: settings.notifyPositionsClosed,
    notifyTradesClosed: settings.notifyTradesClosed,
    notificationsPollSeconds: String(settings.notificationsPollSeconds),
  });

  const save = () =>
    update.mutate({
      notifyBotStopped: values.notifyBotStopped,
      notifyPositionsClosed: values.notifyPositionsClosed,
      notifyTradesClosed: values.notifyTradesClosed,
      notificationsPollSeconds: Number(values.notificationsPollSeconds),
    });
  const error = update.isError
    ? toRussianError(update.error, 'Не удалось сохранить настройки')
    : null;

  return (
    <>
      <h2>Уведомления</h2>
      <SetRow
        noBorder
        title="Остановка робота"
        desc="Ошибка стратегии или автоматическая остановка."
      >
        <SignalSwitch
          checked={values.notifyBotStopped}
          label="Остановка робота"
          onChange={(checked) =>
            setValues((current) => ({ ...current, notifyBotStopped: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Закрытие сделок"
        desc="Ручное/ончейн-закрытие и автоматическая продажа робота. В уведомлении будет PL."
      >
        <SignalSwitch
          checked={values.notifyTradesClosed}
          label="Закрытие сделок"
          onChange={(checked) =>
            setValues((current) => ({ ...current, notifyTradesClosed: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Закрытие всех позиций робота"
        desc="Ручное или автоматическое закрытие всех позиций робота."
      >
        <SignalSwitch
          checked={values.notifyPositionsClosed}
          label="Закрытие всех позиций робота"
          onChange={(checked) =>
            setValues((current) => ({ ...current, notifyPositionsClosed: checked }))
          }
        />
      </SetRow>
      <SetRow
        title="Интервал обновления списка"
        desc="5–600 секунд. Как часто проверяются новые уведомления."
      >
        <input
          className="fa-input"
          style={{ width: 110 }}
          inputMode="numeric"
          aria-label="Интервал обновления списка"
          value={values.notificationsPollSeconds}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              notificationsPollSeconds: event.target.value,
            }))
          }
        />
        <span className="fa-small fa-muted">сек</span>
      </SetRow>
      <SignalSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={error}
        onSave={save}
      />
    </>
  );
}
