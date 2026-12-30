import { toRussianError } from '@/lib/error-messages';
import {
  useSettings,
  useTokenSettings,
  useUpdateSettings,
  useUpdateTokenSettings,
} from '@/features/settings/use-settings';
import { useSettingsV3WatchlistGroups } from '@/features/settings/settings-v3-data';
import { useRef, useState } from 'react';
import {
  useSettingsV3,
  useSettingsV3SaveAction,
  useSettingsV3SectionDraft,
} from '../settings-context';
import {
  buildTokenSettingsPatch,
  buildTradingSettingsPatch,
  type TokensDraft,
  type TradingDraft,
} from '../settings-payloads';
import { normalizeTradingSectionDraft, type TradingSectionDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Loading,
  SettingsV3StandardFields,
} from '../settings-ui';
import { groupOf } from './section-helpers';

export interface TradingSectionViewProps {
  settingsValues: Record<string, string>;
  buyGroupId: string;
  robotGroupId: string;
  groupOptions: ReadonlyArray<{ value: string; label: string }>;
  onSettingsChange: (key: keyof TradingDraft, value: string) => void;
  onTokenChange: (key: keyof TokensDraft, value: string) => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function TradingSectionView({
  settingsValues,
  buyGroupId,
  robotGroupId,
  groupOptions,
  onSettingsChange,
  onTokenChange,
  openGroups,
  onToggleGroup,
}: TradingSectionViewProps) {
  const swapGroup = groupOf('trading', 'swap');
  const marketGroup = groupOf('trading', 'market');
  const tokensGroup = groupOf('trading', 'tokens');
  const robotGroup = groupOf('trading', 'robot');
  const tokenFields = tokensGroup.fields.map((field) => ({ ...field, options: groupOptions }));

  const renderStandard = (group: typeof swapGroup) => (
    <SettingsV3Band
      group={group}
      open={openGroups.has(group.id)}
      onToggle={() => onToggleGroup(group.id)}
    >
      <SettingsV3StandardFields
        fields={group.fields}
        values={settingsValues}
        onChange={(field, value) =>
          onSettingsChange(field.key as keyof TradingDraft, String(value))
        }
      />
    </SettingsV3Band>
  );

  return (
    <>
      {renderStandard(swapGroup)}
      {renderStandard(marketGroup)}
      <SettingsV3Band
        group={tokensGroup}
        open={openGroups.has('tokens')}
        onToggle={() => onToggleGroup('tokens')}
      >
        <SettingsV3StandardFields
          fields={tokenFields}
          values={{ buyGroupId, robotGroupId }}
          onChange={(field, value) => onTokenChange(field.key as keyof TokensDraft, String(value))}
        />
      </SettingsV3Band>
      {renderStandard(robotGroup)}
    </>
  );
}

export function TradingSection() {
  const settings = useSettings();
  const tokenSettings = useTokenSettings();
  const watchlistGroups = useSettingsV3WatchlistGroups();
  const updateSettings = useUpdateSettings();
  const updateTokens = useUpdateTokenSettings();
  const data = settings.data;
  const tokenData = tokenSettings.data;
  const { draft, patch, clear } = useSettingsV3SectionDraft<TradingSectionDraft>(
    'trading',
    (current) => normalizeTradingSectionDraft(current, data, tokenData),
  );
  const { openGroups, toggleGroup } = useSettingsV3();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const settingsDraft = draft.settings ?? {};
  const tokensDraft = draft.tokens ?? {};

  const settingsPatch = data ? buildTradingSettingsPatch(data, settingsDraft) : null;
  const tokensPatch = tokenData ? buildTokenSettingsPatch(tokenData, tokensDraft) : null;
  const dirty = settingsPatch !== null || tokensPatch !== null;
  const pending = saving || updateSettings.isPending || updateTokens.isPending;

  async function onSave(): Promise<void> {
    if (!data || !tokenData || savingRef.current) return;
    const currentSettingsPatch = buildTradingSettingsPatch(data, settingsDraft);
    const currentTokensPatch = buildTokenSettingsPatch(tokenData, tokensDraft);
    if (!currentSettingsPatch && !currentTokensPatch) return;

    savingRef.current = true;
    setSaving(true);
    setSaved(false);
    setError(null);
    let settingsSaved = false;
    let tokensSaved = false;
    const errors: string[] = [];

    if (currentSettingsPatch) {
      try {
        await updateSettings.mutateAsync(currentSettingsPatch);
        settingsSaved = true;
      } catch (err) {
        errors.push(toRussianError(err, 'Не удалось сохранить настройки трейдинга'));
      }
    }
    if (currentTokensPatch) {
      try {
        await updateTokens.mutateAsync(currentTokensPatch);
        tokensSaved = true;
      } catch (err) {
        errors.push(toRussianError(err, 'Не удалось сохранить группы токенов'));
      }
    }

    try {
      if (errors.length === 0) {
        clear();
        setSaved(true);
        setError(null);
      } else {
        const nextDraft: Partial<TradingSectionDraft> = {};
        if (settingsSaved) nextDraft.settings = undefined;
        if (tokensSaved) nextDraft.tokens = undefined;
        if (Object.keys(nextDraft).length > 0) patch(nextDraft);
        setSaved(false);
        setError(errors.join(' · '));
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  useSettingsV3SaveAction('trading', { dirty, pending, saved, error, onSave });

  if (settings.isPending || tokenSettings.isPending || watchlistGroups.isPending) {
    return <SettingsV3Loading label="Загружаю настройки трейдинга…" />;
  }
  if (settings.isError || tokenSettings.isError || watchlistGroups.isError || !data || !tokenData) {
    return (
      <SettingsV3Error
        message={toRussianError(
          settings.error ?? tokenSettings.error ?? watchlistGroups.error,
          'Не удалось загрузить настройки трейдинга',
        )}
        onRetry={() => {
          void settings.refetch();
          void tokenSettings.refetch();
          void watchlistGroups.refetch();
        }}
      />
    );
  }

  const settingsValues: Record<string, string> = {};
  for (const group of [
    groupOf('trading', 'swap'),
    groupOf('trading', 'market'),
    groupOf('trading', 'robot'),
  ]) {
    for (const field of group.fields) {
      const draftValue = (settingsDraft as Record<string, string | undefined>)[field.key];
      const serverValue = (data as unknown as Record<string, unknown>)[field.key];
      settingsValues[field.key] = draftValue ?? String(serverValue ?? '');
    }
  }

  const watchlist = watchlistGroups.data?.groups ?? [];
  const groupOptions = [
    { value: '', label: 'По умолчанию (Избранное)' },
    ...watchlist.map((group) => ({ value: group.id, label: group.name })),
  ];

  const editSettings = (key: keyof TradingDraft, value: string) => {
    setSaved(false);
    setError(null);
    patch({ settings: { ...settingsDraft, [key]: value } });
  };
  const editTokens = (key: keyof TokensDraft, value: string) => {
    setSaved(false);
    setError(null);
    patch({ tokens: { ...tokensDraft, [key]: value } });
  };

  return (
    <TradingSectionView
      settingsValues={settingsValues}
      buyGroupId={tokensDraft.buyGroupId ?? tokenData.buyGroupId ?? ''}
      robotGroupId={tokensDraft.robotGroupId ?? tokenData.robotGroupId ?? ''}
      groupOptions={groupOptions}
      onSettingsChange={editSettings}
      onTokenChange={editTokens}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
