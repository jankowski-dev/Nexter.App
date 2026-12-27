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
  TextField,
} from './settings-form';
import { useSettings, useUpdateSettings } from './use-settings';
import { SetRow, SignalError, SignalLoading, SignalSaveBar } from './signal-settings-ui';

export function TasksSettingsPage() {
  const signal = useSignalDesign();
  const settings = useSettings();

  if (settings.isPending) {
    return signal ? (
      <>
        <h2>Задачи и заметки</h2>
        <SignalLoading label="Загружаю настройки задач…" />
      </>
    ) : (
      <LoadingRows rows={4} />
    );
  }
  if (settings.isError) {
    const message = toRussianError(settings.error, 'Не удалось загрузить настройки задач');
    return signal ? (
      <>
        <h2>Задачи и заметки</h2>
        <SignalError message={message} onRetry={() => void settings.refetch()} />
      </>
    ) : (
      <ErrorState message={message} onRetry={() => void settings.refetch()} />
    );
  }

  return <TasksForm settings={settings.data} />;
}

function TasksForm({ settings }: { settings: Settings }) {
  const signal = useSignalDesign();
  const update = useUpdateSettings();
  const [values, setValues] = useState({
    taskReminderLeadMinutes: String(settings.taskReminderLeadMinutes),
    taskDefaultDueTime: settings.taskDefaultDueTime,
    autosaveIntervalSeconds: String(settings.autosaveIntervalSeconds),
  });

  const set = (key: keyof typeof values, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const save = () =>
    update.mutate({
      taskReminderLeadMinutes: Number(values.taskReminderLeadMinutes),
      taskDefaultDueTime: values.taskDefaultDueTime,
      autosaveIntervalSeconds: Number(values.autosaveIntervalSeconds),
    });
  const error = update.isError
    ? toRussianError(update.error, 'Не удалось сохранить настройки')
    : null;

  if (signal) {
    return (
      <>
        <h2>Задачи и заметки</h2>
        <SetRow noBorder title="Напоминание заранее" desc="1–60 минут. Используется ботом Viber.">
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label="Напоминание заранее"
            value={values.taskReminderLeadMinutes}
            onChange={(event) => set('taskReminderLeadMinutes', event.target.value)}
          />
          <span className="fa-small fa-muted">мин</span>
        </SetRow>
        <SetRow title="Время задачи по умолчанию" desc="Формат HH:MM. Применяется к новым задачам.">
          <input
            className="fa-input"
            style={{ width: 110 }}
            type="time"
            aria-label="Время задачи по умолчанию"
            value={values.taskDefaultDueTime}
            onChange={(event) => set('taskDefaultDueTime', event.target.value)}
          />
        </SetRow>
        <SetRow title="Интервал автосохранения" desc="5–60 секунд. Общий для заметок и задач.">
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label="Интервал автосохранения"
            value={values.autosaveIntervalSeconds}
            onChange={(event) => set('autosaveIntervalSeconds', event.target.value)}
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
      title="Задачи и заметки"
      description="Напоминания, время задачи по умолчанию и автосохранение."
    >
      <SettingsCard title="Задачи">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Напоминание заранее"
            hint="1–60 минут. Используется ботом Viber."
            value={values.taskReminderLeadMinutes}
            onChange={(value) => set('taskReminderLeadMinutes', value)}
            min={1}
            max={60}
            suffix="мин"
          />
          <TextField
            label="Время задачи по умолчанию"
            hint="Формат HH:MM. Применяется к новым задачам."
            type="time"
            value={values.taskDefaultDueTime}
            onChange={(value) => set('taskDefaultDueTime', value)}
          />
        </div>
      </SettingsCard>
      <SettingsCard title="Автосохранение">
        <NumberField
          label="Интервал автосохранения"
          hint="5–60 секунд. Общий для заметок и задач."
          value={values.autosaveIntervalSeconds}
          onChange={(value) => set('autosaveIntervalSeconds', value)}
          min={5}
          max={60}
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
