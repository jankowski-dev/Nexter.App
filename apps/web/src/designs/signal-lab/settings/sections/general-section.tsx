import { toRussianError } from '@/lib/error-messages';
import { useSettings } from '@/features/settings/use-settings';
import { useSettingsV3, useSettingsV3SectionDraft } from '../settings-context';
import { buildGeneralPatch, type GeneralDraft } from '../settings-payloads';
import { normalizeGeneralDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Loading,
  SettingsV3StandardFields,
} from '../settings-ui';
import { groupOf, usePatchSettingsSave } from './section-helpers';

export interface GeneralSectionViewProps {
  timezone: string;
  includeGasInCostBasis: boolean;
  onTimezoneChange: (value: string) => void;
  onIncludeGasChange: (value: boolean) => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function GeneralSectionView({
  timezone,
  includeGasInCostBasis,
  onTimezoneChange,
  onIncludeGasChange,
  openGroups,
  onToggleGroup,
}: GeneralSectionViewProps) {
  const timeGroup = groupOf('general', 'time');
  const purchaseGroup = groupOf('general', 'purchase');
  return (
    <>
      <SettingsV3Band
        group={timeGroup}
        open={openGroups.has('time')}
        onToggle={() => onToggleGroup('time')}
      >
        <SettingsV3StandardFields
          fields={timeGroup.fields}
          values={{ timezone }}
          onChange={(_field, value) => onTimezoneChange(String(value))}
          single
        />
      </SettingsV3Band>
      <SettingsV3Band
        group={purchaseGroup}
        open={openGroups.has('purchase')}
        onToggle={() => onToggleGroup('purchase')}
      >
        <SettingsV3StandardFields
          fields={purchaseGroup.fields}
          values={{ includeGasInCostBasis }}
          onChange={(_field, value) => onIncludeGasChange(Boolean(value))}
          single
        />
      </SettingsV3Band>
    </>
  );
}

export function GeneralSection() {
  const settings = useSettings();
  const data = settings.data;
  const { draft, patch, clear } = useSettingsV3SectionDraft<GeneralDraft>('general', (current) =>
    normalizeGeneralDraft(current, data),
  );
  const { openGroups, toggleGroup } = useSettingsV3();

  const saveState = usePatchSettingsSave({
    section: 'general',
    settingsData: data,
    draft,
    clear,
    buildPatch: buildGeneralPatch,
    errorFallback: 'Не удалось сохранить общие настройки',
  });

  if (settings.isPending) return <SettingsV3Loading label="Загружаю настройки…" />;
  if (settings.isError || !data) {
    return (
      <SettingsV3Error
        message={toRussianError(settings.error, 'Не удалось загрузить общие настройки')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  const edit = (next: Partial<GeneralDraft>) => {
    saveState.markEdited();
    patch(next);
  };

  return (
    <GeneralSectionView
      timezone={draft.timezone ?? data.timezone}
      includeGasInCostBasis={draft.includeGasInCostBasis ?? data.includeGasInCostBasis}
      onTimezoneChange={(value) => edit({ timezone: value })}
      onIncludeGasChange={(value) => edit({ includeGasInCostBasis: value })}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
