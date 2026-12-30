import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectMenu } from '@/components/ui/select-menu';
import { Switch } from '@/components/ui/switch';
import { toRussianError } from '@/lib/error-messages';
import { useSettings, useUpdateSettings } from '@/features/settings/use-settings';
import { useSettingsV3Ai } from '@/features/settings/settings-v3-data';
import type { AiTestResponse } from '@nexter/contracts';
import { useRef, useState } from 'react';
import {
  useSettingsV3,
  useSettingsV3SaveAction,
  useSettingsV3SectionDraft,
} from '../settings-context';
import { buildAiUpdateRequest, parseAudioMaxMb, type AiDraft } from '../settings-payloads';
import { normalizeAiDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import { SettingsV3Icon } from '../settings-icons';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Field,
  SettingsV3Loading,
  SettingsV3StandardFields,
  SettingsV3Status,
} from '../settings-ui';
import { groupOf } from './section-helpers';

export interface AiSectionValues {
  enabled: boolean;
  model: string;
  reasoning: 'fast' | 'reasoning';
  temperature: string;
  maxTokens: string;
  fallbackToRaw: boolean;
  apiKey: string;
}

export interface AiSectionViewProps {
  values: AiSectionValues;
  hasApiKey: boolean;
  onChange: (patch: Partial<AiDraft>) => void;
  testResult: AiTestResponse | null;
  testError: string | null;
  testPending: boolean;
  testDisabled: boolean;
  testTitle?: string;
  onTest: () => void;
  clearKeyPending: boolean;
  clearKeyError: string | null;
  clearKeyNotice: string | null;
  onClearKey: () => void;
  audioMaxMb: string;
  onAudioChange: (value: string) => void;
  audioDirty: boolean;
  audioPending: boolean;
  audioError: string | null;
  audioNotice: string | null;
  onApplyAudio: () => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function AiSectionView({
  values,
  hasApiKey,
  onChange,
  testResult,
  testError,
  testPending,
  testDisabled,
  testTitle,
  onTest,
  clearKeyPending,
  clearKeyError,
  clearKeyNotice,
  onClearKey,
  audioMaxMb,
  onAudioChange,
  audioDirty,
  audioPending,
  audioError,
  audioNotice,
  onApplyAudio,
  openGroups,
  onToggleGroup,
}: AiSectionViewProps) {
  const modelGroup = groupOf('ai', 'ai-model');
  const paramsGroup = groupOf('ai', 'ai-params');
  const audioGroup = groupOf('ai', 'ai-audio');
  const enabledField = modelGroup.fields.find((field) => field.id === 'ai-enabled')!;
  const keyField = modelGroup.fields.find((field) => field.id === 'ai-key')!;
  const modelField = modelGroup.fields.find((field) => field.id === 'ai-model-select')!;
  const reasoningField = modelGroup.fields.find((field) => field.id === 'ai-reasoning')!;
  const audioField = audioGroup.fields[0]!;

  return (
    <>
      <SettingsV3Band
        group={modelGroup}
        open={openGroups.has('ai-model')}
        onToggle={() => onToggleGroup('ai-model')}
      >
        <div className="sl-v3-fields">
          <SettingsV3Field
            id="ai-enabled"
            label={enabledField.label}
            help={enabledField.desc}
            className="sl-v3-field--first"
          >
            <Switch
              checked={values.enabled}
              label={enabledField.ariaLabel ?? enabledField.label}
              onChange={(checked) => onChange({ enabled: checked })}
            />
          </SettingsV3Field>
          <SettingsV3Field
            id="ai-reasoning"
            label={reasoningField.label}
            help={reasoningField.desc}
            className="sl-v3-field--first"
          >
            <SegmentedControl
              value={values.reasoning}
              ariaLabel={reasoningField.ariaLabel ?? reasoningField.label}
              options={(reasoningField.options ?? []).map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onChange={(next) => onChange({ reasoning: next as 'fast' | 'reasoning' })}
            />
          </SettingsV3Field>
          <SettingsV3Field
            id="ai-model-select"
            label={modelField.label}
            help={modelField.desc}
            className="sl-v3-field--last"
          >
            <SelectMenu
              value={values.model}
              options={modelField.options ?? []}
              ariaLabel={modelField.ariaLabel ?? modelField.label}
              onChange={(next) => onChange({ model: next })}
            />
          </SettingsV3Field>
          <SettingsV3Field
            id="ai-key"
            label={keyField.label}
            help={keyField.desc}
            className="sl-v3-field--last sl-v3-field--key"
            controlClassName="sl-v3-field-ctl--inline"
          >
            <span className="sl-v3-inline-actions">
              <Input
                className="ui-input sl-v3-key-input"
                type="password"
                aria-label={keyField.ariaLabel ?? keyField.label}
                autoComplete="off"
                placeholder={keyField.placeholder ?? 'sk-...'}
                value={values.apiKey}
                onChange={(event) => onChange({ apiKey: event.target.value })}
              />
              <Button
                variant="secondary"
                onClick={onTest}
                disabled={testDisabled || testPending}
                title={testTitle}
              >
                <SettingsV3Icon name="zap" size={14} />
                {testPending ? 'Проверяю…' : 'Проверить подключение'}
              </Button>
              {hasApiKey ? (
                <Button
                  variant="secondary"
                  className="sl-v3-btn-danger"
                  onClick={onClearKey}
                  disabled={clearKeyPending}
                >
                  <SettingsV3Icon name="x" size={14} />
                  Удалить ключ
                </Button>
              ) : null}
            </span>
          </SettingsV3Field>
        </div>
        {testResult ? (
          <SettingsV3Status tone={testResult.ok ? 'success' : 'error'}>
            {testResult.ok
              ? `Подключение работает · ${testResult.latencyMs} мс · ${testResult.model}`
              : `Ошибка: ${testResult.error ?? 'неизвестная'}`}
          </SettingsV3Status>
        ) : null}
        {testError ? <SettingsV3Status tone="error">{testError}</SettingsV3Status> : null}
        {clearKeyNotice ? (
          <SettingsV3Status tone="success">{clearKeyNotice}</SettingsV3Status>
        ) : null}
        {clearKeyError ? <SettingsV3Status tone="error">{clearKeyError}</SettingsV3Status> : null}
      </SettingsV3Band>

      <SettingsV3Band
        group={paramsGroup}
        open={openGroups.has('ai-params')}
        onToggle={() => onToggleGroup('ai-params')}
      >
        <SettingsV3StandardFields
          fields={paramsGroup.fields}
          values={{
            temperature: values.temperature,
            maxTokens: values.maxTokens,
            fallbackToRaw: values.fallbackToRaw,
          }}
          onChange={(field, value) => {
            if (field.key === 'temperature') onChange({ temperature: String(value) });
            else if (field.key === 'maxTokens') onChange({ maxTokens: String(value) });
            else if (field.key === 'fallbackToRaw') onChange({ fallbackToRaw: Boolean(value) });
          }}
        />
      </SettingsV3Band>

      <SettingsV3Band
        group={audioGroup}
        open={openGroups.has('ai-audio')}
        onToggle={() => onToggleGroup('ai-audio')}
      >
        <div className="sl-v3-fields sl-v3-fields--single">
          <SettingsV3Field
            id="ai-audio-mb"
            label={audioField.label}
            help={audioField.desc}
            className="sl-v3-field--first sl-v3-field--last"
            controlClassName="sl-v3-field-ctl--inline"
          >
            <span className="sl-v3-inline-actions">
              <span className="sl-v3-audio-wrap">
                <Input
                  className="ui-input sl-v3-audio-input"
                  type="text"
                  inputMode="numeric"
                  aria-label={audioField.ariaLabel ?? audioField.label}
                  value={audioMaxMb}
                  onChange={(event) => onAudioChange(event.target.value)}
                />
                <span className="sl-v3-audio-unit">МБ</span>
              </span>
              <Button
                variant="secondary"
                onClick={onApplyAudio}
                disabled={audioPending || !audioDirty}
              >
                <SettingsV3Icon name="check" size={14} />
                {audioPending ? 'Применяю…' : 'Применить лимит'}
              </Button>
            </span>
          </SettingsV3Field>
        </div>
        {audioError ? <SettingsV3Status tone="error">{audioError}</SettingsV3Status> : null}
        {audioNotice ? <SettingsV3Status tone="success">{audioNotice}</SettingsV3Status> : null}
      </SettingsV3Band>
    </>
  );
}

export function AiSection() {
  const ai = useSettingsV3Ai();
  const generalSettings = useSettings();
  const updateSettings = useUpdateSettings();
  const aiData = ai.settings.data;
  const generalData = generalSettings.data;
  const { draft, patch } = useSettingsV3SectionDraft<AiDraft>('ai', (current) =>
    normalizeAiDraft(current, aiData, generalData?.audioMaxMb),
  );
  const { openGroups, toggleGroup } = useSettingsV3();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<AiTestResponse | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [clearKeyNotice, setClearKeyNotice] = useState<string | null>(null);
  const [clearKeyError, setClearKeyError] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const savingRef = useRef(false);

  const request = aiData ? buildAiUpdateRequest(aiData, draft) : null;
  const dirty = request !== null;
  const pending = ai.save.isPending;

  async function onSave(): Promise<void> {
    if (!aiData || savingRef.current) return;
    const current = buildAiUpdateRequest(aiData, draft);
    if (!current) return;
    savingRef.current = true;
    setError(null);
    setSaved(false);
    try {
      await ai.save.mutateAsync(current);
      patch({
        enabled: undefined,
        model: undefined,
        reasoning: undefined,
        temperature: undefined,
        maxTokens: undefined,
        fallbackToRaw: undefined,
        apiKey: undefined,
      });
      setSaved(true);
      setTestResult(null);
      setTestError(null);
      setClearKeyError(null);
    } catch (err) {
      setSaved(false);
      setError(toRussianError(err, 'Не удалось сохранить настройки ИИ'));
    } finally {
      savingRef.current = false;
    }
  }

  useSettingsV3SaveAction('ai', { dirty, pending, saved, error, onSave });

  if (ai.settings.isPending || generalSettings.isPending) {
    return <SettingsV3Loading label="Загружаю настройки ИИ…" />;
  }
  if (ai.settings.isError || generalSettings.isError || !aiData || !generalData) {
    return (
      <SettingsV3Error
        message={toRussianError(
          ai.settings.error ?? generalSettings.error,
          'Не удалось загрузить настройки ИИ',
        )}
        onRetry={() => {
          void ai.settings.refetch();
          void generalSettings.refetch();
        }}
      />
    );
  }

  const values: AiSectionValues = {
    enabled: draft.enabled ?? aiData.enabled,
    model: draft.model ?? aiData.model,
    reasoning: draft.reasoning ?? aiData.reasoning,
    temperature: draft.temperature ?? aiData.temperature.toFixed(2),
    maxTokens: draft.maxTokens ?? String(aiData.maxTokens),
    fallbackToRaw: draft.fallbackToRaw ?? aiData.fallbackToRaw,
    apiKey: draft.apiKey ?? '',
  };

  const testDisabled = ai.test.isPending || dirty || !values.enabled || !aiData.hasApiKey;
  const testTitle = dirty
    ? 'Сначала сохраните изменения'
    : !values.enabled
      ? 'Включите модуль и сохраните'
      : !aiData.hasApiKey
        ? 'Сначала сохраните API-ключ'
        : undefined;

  const audioMaxMb = draft.audioMaxMb ?? String(generalData.audioMaxMb);
  const serverAudioMaxMb = generalData.audioMaxMb;
  const audioDirty =
    draft.audioMaxMb !== undefined && draft.audioMaxMb.trim() !== String(serverAudioMaxMb);

  const change = (next: Partial<AiDraft>) => {
    setSaved(false);
    setError(null);
    setTestResult(null);
    setTestError(null);
    setClearKeyError(null);
    patch(next);
  };

  async function runTest(): Promise<void> {
    setTestResult(null);
    setTestError(null);
    try {
      const result = await ai.test.mutateAsync();
      setTestResult(result);
    } catch (err) {
      setTestError(toRussianError(err, 'Не удалось проверить подключение'));
    }
  }

  async function clearKey(): Promise<void> {
    setClearKeyError(null);
    setClearKeyNotice(null);
    setTestResult(null);
    setTestError(null);
    try {
      await ai.clearKey.mutateAsync();
      patch({ apiKey: undefined });
      setSaved(false);
      setClearKeyNotice('API-ключ удалён.');
    } catch (err) {
      setClearKeyError(toRussianError(err, 'Не удалось удалить ключ'));
    }
  }

  function changeAudio(value: string): void {
    setAudioError(null);
    setAudioNotice(null);
    patch({ audioMaxMb: value });
  }

  async function applyAudio(): Promise<void> {
    const parsed = parseAudioMaxMb(draft.audioMaxMb ?? '');
    if (parsed === null) {
      setAudioNotice(null);
      setAudioError('Лимит аудио должен быть целым числом от 1 до 20 МБ.');
      return;
    }
    if (parsed === serverAudioMaxMb) {
      setAudioError(null);
      setAudioNotice(null);
      patch({ audioMaxMb: undefined });
      return;
    }
    setAudioError(null);
    setAudioNotice(null);
    try {
      await updateSettings.mutateAsync({ audioMaxMb: parsed });
      patch({ audioMaxMb: undefined });
      setAudioNotice('Лимит аудио сохранён.');
    } catch (err) {
      setAudioError(toRussianError(err, 'Не удалось сохранить лимит аудио'));
    }
  }

  return (
    <AiSectionView
      values={values}
      hasApiKey={aiData.hasApiKey}
      onChange={change}
      testResult={testResult}
      testError={testError}
      testPending={ai.test.isPending}
      testDisabled={testDisabled}
      testTitle={testTitle}
      onTest={() => void runTest()}
      clearKeyPending={ai.clearKey.isPending}
      clearKeyError={clearKeyError}
      clearKeyNotice={clearKeyNotice}
      onClearKey={() => void clearKey()}
      audioMaxMb={audioMaxMb}
      onAudioChange={changeAudio}
      audioDirty={audioDirty}
      audioPending={updateSettings.isPending}
      audioError={audioError}
      audioNotice={audioNotice}
      onApplyAudio={() => void applyAudio()}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
