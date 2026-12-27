import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import type { Settings } from '@nexter/contracts';
import { useState } from 'react';
import {
  NumberField,
  SettingsCard,
  SettingsPageShell,
  SettingsSaveBar,
  ToggleField,
} from './settings-form';
import { useSettings, useUpdateSettings } from './use-settings';
import {
  SetRow,
  SignalError,
  SignalLoading,
  SignalSaveBar,
  SignalSwitch,
} from './signal-settings-ui';

export function NotificationsSettingsPage() {
  const signal = useSignalDesign();
  const settings = useSettings();

  if (settings.isPending) {
    return signal ? (
      <>
        <h2>Уведомления</h2>
        <SignalLoading label="Загружаю настройки уведомлений…" />
      </>
    ) : (
      <LoadingRows rows={4} />
    );
  }
  if (settings.isError) {
    const message = toRussianError(settings.error, 'Не удалось загрузить настройки уведомлений');
    return signal ? (
      <>
        <h2>Уведомления</h2>
        <SignalError message={message} onRetry={() => void settings.refetch()} />
      </>
    ) : (
      <ErrorState message={message} onRetry={() => void settings.refetch()} />
    );
  }

  return <NotificationsForm settings={settings.data} />;
}

function NotificationsForm({ settings }: { settings: Settings }) {
  const signal = useSignalDesign();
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

  if (signal) {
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

  return (
    <SettingsPageShell
      title="Уведомления"
      description="Какие события показывать и как часто обновлять список."
    >
      <SettingsCard title="События">
        <ToggleField
          label="Остановка робота"
          hint="Ошибка стратегии или автоматическая остановка."
          checked={values.notifyBotStopped}
          onChange={(checked) =>
            setValues((current) => ({ ...current, notifyBotStopped: checked }))
          }
        />
        <ToggleField
          label="Закрытие сделок"
          hint="Ручное/ончейн-закрытие и автоматическая продажа робота. В уведомлении будет PL."
          checked={values.notifyTradesClosed}
          onChange={(checked) =>
            setValues((current) => ({ ...current, notifyTradesClosed: checked }))
          }
        />
        <ToggleField
          label="Закрытие всех позиций робота"
          hint="Ручное или автоматическое закрытие всех позиций робота."
          checked={values.notifyPositionsClosed}
          onChange={(checked) =>
            setValues((current) => ({ ...current, notifyPositionsClosed: checked }))
          }
        />
      </SettingsCard>
      <SettingsCard title="Обновление">
        <NumberField
          label="Интервал обновления списка"
          hint="5–600 секунд."
          value={values.notificationsPollSeconds}
          onChange={(value) =>
            setValues((current) => ({ ...current, notificationsPollSeconds: value }))
          }
          min={5}
          max={600}
          suffix="сек"
        />
      </SettingsCard>
      <SettingsSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={error}
        onSave={save}
      />
    </SettingsPageShell>
  );
}
