import { toRussianError } from '@/lib/error-messages';
import type { Settings } from '@nexter/contracts';
import { useState } from 'react';
import { useSettings, useUpdateSettings } from './use-settings';
import { SetRow, SignalError, SignalLoading, SignalSaveBar } from './signal-settings-ui';

export function TasksSettingsPage() {
  const settings = useSettings();

  if (settings.isPending) {
    return (
      <>
        <h2>Задачи и заметки</h2>
        <SignalLoading label="Загружаю настройки задач…" />
      </>
    );
  }
  if (settings.isError) {
    const message = toRussianError(settings.error, 'Не удалось загрузить настройки задач');
    return (
      <>
        <h2>Задачи и заметки</h2>
        <SignalError message={message} onRetry={() => void settings.refetch()} />
      </>
    );
  }

  return <TasksForm settings={settings.data} />;
}

function TasksForm({ settings }: { settings: Settings }) {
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
