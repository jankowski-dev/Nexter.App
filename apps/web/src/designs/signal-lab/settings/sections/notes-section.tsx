import { toRussianError } from '@/lib/error-messages';
import { useSettings } from '@/features/settings/use-settings';
import { useSettingsV3, useSettingsV3SectionDraft } from '../settings-context';
import { buildNotesPatch, type NotesDraft } from '../settings-payloads';
import { normalizeNotesDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Loading,
  SettingsV3StandardFields,
} from '../settings-ui';
import { groupOf, usePatchSettingsSave } from './section-helpers';

export interface NotesSectionViewProps {
  autosaveIntervalSeconds: string;
  onAutosaveChange: (value: string) => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function NotesSectionView({
  autosaveIntervalSeconds,
  onAutosaveChange,
  openGroups,
  onToggleGroup,
}: NotesSectionViewProps) {
  const notesGroup = groupOf('notes', 'notes-store');
  return (
    <SettingsV3Band
      group={notesGroup}
      open={openGroups.has('notes-store')}
      onToggle={() => onToggleGroup('notes-store')}
    >
      <SettingsV3StandardFields
        fields={notesGroup.fields}
        values={{ autosaveIntervalSeconds }}
        onChange={(_field, value) => onAutosaveChange(String(value))}
        single
      />
    </SettingsV3Band>
  );
}

export function NotesSection() {
  const settings = useSettings();
  const data = settings.data;
  const { draft, patch, clear } = useSettingsV3SectionDraft<NotesDraft>('notes', (current) =>
    normalizeNotesDraft(current, data),
  );
  const { openGroups, toggleGroup } = useSettingsV3();

  const saveState = usePatchSettingsSave({
    section: 'notes',
    settingsData: data,
    draft,
    clear,
    buildPatch: buildNotesPatch,
    errorFallback: 'Не удалось сохранить настройки заметок',
  });

  if (settings.isPending) return <SettingsV3Loading label="Загружаю настройки…" />;
  if (settings.isError || !data) {
    return (
      <SettingsV3Error
        message={toRussianError(settings.error, 'Не удалось загрузить настройки заметок')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  return (
    <NotesSectionView
      autosaveIntervalSeconds={
        draft.autosaveIntervalSeconds ?? String(data.autosaveIntervalSeconds)
      }
      onAutosaveChange={(value) => {
        saveState.markEdited();
        patch({ autosaveIntervalSeconds: value });
      }}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
