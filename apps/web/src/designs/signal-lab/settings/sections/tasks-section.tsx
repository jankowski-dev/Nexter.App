import { toRussianError } from '@/lib/error-messages';
import { useSettings } from '@/features/settings/use-settings';
import { useSettingsV3, useSettingsV3SectionDraft } from '../settings-context';
import { buildTasksPatch, type TasksDraft } from '../settings-payloads';
import { normalizeTasksDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Loading,
  SettingsV3StandardFields,
} from '../settings-ui';
import { groupOf, usePatchSettingsSave } from './section-helpers';

export interface TasksSectionViewProps {
  reminderLeadMinutes: string;
  defaultDueTime: string;
  onReminderChange: (value: string) => void;
  onDefaultDueTimeChange: (value: string) => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function TasksSectionView({
  reminderLeadMinutes,
  defaultDueTime,
  onReminderChange,
  onDefaultDueTimeChange,
  openGroups,
  onToggleGroup,
}: TasksSectionViewProps) {
  const deadlinesGroup = groupOf('tasks', 'deadlines');
  return (
    <SettingsV3Band
      group={deadlinesGroup}
      open={openGroups.has('deadlines')}
      onToggle={() => onToggleGroup('deadlines')}
    >
      <SettingsV3StandardFields
        fields={deadlinesGroup.fields}
        values={{
          taskReminderLeadMinutes: reminderLeadMinutes,
          taskDefaultDueTime: defaultDueTime,
        }}
        onChange={(field, value) => {
          if (field.key === 'taskReminderLeadMinutes') onReminderChange(String(value));
          else if (field.key === 'taskDefaultDueTime') onDefaultDueTimeChange(String(value));
        }}
      />
    </SettingsV3Band>
  );
}

export function TasksSection() {
  const settings = useSettings();
  const data = settings.data;
  const { draft, patch, clear } = useSettingsV3SectionDraft<TasksDraft>('tasks', (current) =>
    normalizeTasksDraft(current, data),
  );
  const { openGroups, toggleGroup } = useSettingsV3();

  const saveState = usePatchSettingsSave({
    section: 'tasks',
    settingsData: data,
    draft,
    clear,
    buildPatch: buildTasksPatch,
    errorFallback: 'Не удалось сохранить настройки задач',
  });

  if (settings.isPending) return <SettingsV3Loading label="Загружаю настройки…" />;
  if (settings.isError || !data) {
    return (
      <SettingsV3Error
        message={toRussianError(settings.error, 'Не удалось загрузить настройки задач')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  const edit = (next: Partial<TasksDraft>) => {
    saveState.markEdited();
    patch(next);
  };

  return (
    <TasksSectionView
      reminderLeadMinutes={draft.taskReminderLeadMinutes ?? String(data.taskReminderLeadMinutes)}
      defaultDueTime={draft.taskDefaultDueTime ?? data.taskDefaultDueTime}
      onReminderChange={(value) => edit({ taskReminderLeadMinutes: value })}
      onDefaultDueTimeChange={(value) => edit({ taskDefaultDueTime: value })}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
