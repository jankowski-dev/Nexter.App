import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { formatDate, formatUsd } from '@/lib/format';
import { useEffect, useState } from 'react';
import type { BotStrategyTemplate, SandboxPreset, SandboxReplayDetail } from '@nexter/contracts';
import { formToParams, paramsToForm } from '../testing/strategy-params';
import {
  useCreateSandboxReplay,
  useSandboxCoverage,
  useSandboxPresets,
  useSandboxReplayPreflight,
  useSandboxStrategies,
  useSandboxTokens,
} from './sandbox-hooks';
import {
  sandboxReplayCreateError,
  sandboxReplayPartialConfirm,
  sandboxReplayPeriodLabel,
  sandboxReplayPreflightSummary,
} from './sandbox-replay-helpers';
import {
  sandboxReplayCreatePayload,
  sandboxReplayPreflightPayload,
  sandboxReplayToggleToken,
  validateSandboxReplayForm,
  type SandboxReplayFormValues,
} from './sandbox-replay-form';
import {
  resetSandboxReplaySettings,
  sandboxReplaySettingFields,
  type SandboxSettingKey,
} from './sandbox-replay-settings';
import { sandboxCoverageBadge, sandboxChainLabels } from './sandbox-token-list';
import {
  sandboxV2PresetStatusLabels,
  sandboxV2PresetStatusTones,
  sandboxV2PresetValues,
  sandboxV2ValidationStep,
} from './sandbox-v2-helpers';
import { SandboxPresetEditorDrawer } from './sandbox-v2-presets';
import {
  SandboxV2Notice,
  SandboxV2ParamFields,
  SandboxV2Progress,
  SandboxV2TokenChip,
  SandboxV2TokenMonogram,
} from './sandbox-v2-ui';

const EMPTY_TEMPLATES: BotStrategyTemplate[] = [];
const EMPTY_PRESETS: SandboxPreset[] = [];

const STRATEGY_ICON_MAP: Record<string, OmIconName> = {
  rocket: 'bolt',
  layers: 'coin-stacks',
  bands: 'activity',
  shield: 'shield',
  channel: 'trending',
  grid: 'list',
  refresh: 'refresh',
  reversal: 'arrow-down',
  trend: 'trending',
  squeeze: 'target',
  limit: 'target',
  bolt: 'bolt',
  coins: 'coins',
};

function strategyIcon(icon: string): OmIconName {
  return STRATEGY_ICON_MAP[icon] ?? 'activity';
}

function coverageTone(
  status: 'ok' | 'partial' | 'missing' | 'unknown',
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'ok') return 'success';
  if (status === 'partial') return 'warning';
  if (status === 'missing') return 'danger';
  return 'neutral';
}

function chainLabel(chain: string): string {
  return (sandboxChainLabels as Record<string, string>)[chain] ?? chain.toUpperCase();
}

const WIZARD_STEPS = ['Стратегия', 'Токены', 'Период и капитал', 'Издержки и запуск'];

export function SandboxV2Wizard({
  values,
  onChange,
  step,
  onStepChange,
  presetId,
  presetName,
  onPresetChange,
  onOpenTokens,
  onCancel,
  onCreated,
}: {
  values: SandboxReplayFormValues;
  onChange: (updater: (current: SandboxReplayFormValues) => SandboxReplayFormValues) => void;
  step: number;
  onStepChange: (step: number) => void;
  presetId: string | null;
  presetName: string | null;
  onPresetChange: (preset: SandboxPreset | null) => void;
  onOpenTokens: () => void;
  onCancel: () => void;
  onCreated: (replay: SandboxReplayDetail) => void;
}) {
  const confirm = useConfirm();
  const tokens = useSandboxTokens(true);
  const coverage = useSandboxCoverage(true);
  const presets = useSandboxPresets({ includeArchived: false });
  const strategies = useSandboxStrategies();
  const preflightPayload = sandboxReplayPreflightPayload(values, true);
  const preflight = useSandboxReplayPreflight(preflightPayload);
  const createReplay = useCreateSandboxReplay();

  const [errors, setErrors] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [guideTemplate, setGuideTemplate] = useState<BotStrategyTemplate | null>(null);
  const [presetEditorOpen, setPresetEditorOpen] = useState(false);

  const templates = strategies.data?.data ?? EMPTY_TEMPLATES;
  const templatesError = strategies.isError
    ? toRussianError(strategies.error, 'Не удалось загрузить стратегии')
    : null;
  const selectedTemplate =
    templates.find((template) => template.key === values.strategyKey) ?? null;
  const tokenList = tokens.data?.tokens ?? [];
  const coverageByKey = new Map(
    (coverage.data?.tokens ?? []).map((entry) => [entry.tokenKey, entry]),
  );
  const summary = sandboxReplayPreflightSummary({
    tokenKeys: values.tokenKeys,
    preflight: preflight.data,
    pending: preflight.isPending,
    failed: preflight.isError,
  });
  const createDisabled =
    createReplay.isPending ||
    !selectedTemplate ||
    preflightPayload === null ||
    preflight.isPending ||
    preflight.isError ||
    summary.blocked;
  const launchLabel = createReplay.isPending
    ? 'Ставлю в очередь…'
    : summary.requiresConfirmation
      ? 'Проверить и запустить'
      : 'Запустить прогон';

  useEffect(() => {
    if (!selectedTemplate) return;
    if (Object.keys(values.strategyParams).length > 0) return;
    const defaults = paramsToForm(selectedTemplate.defaultParams);
    if (Object.keys(defaults).length === 0) return;
    onChange((current) =>
      Object.keys(current.strategyParams).length > 0
        ? current
        : { ...current, strategyParams: defaults },
    );
  }, [selectedTemplate, values.strategyParams, onChange]);

  const showErrors = (next: string[]): void => {
    setErrors(next);
    setSubmitError(null);
  };

  function update<K extends keyof SandboxReplayFormValues>(
    key: K,
    value: SandboxReplayFormValues[K],
  ): void {
    onChange((current) => ({ ...current, [key]: value }));
  }

  function selectStrategy(key: string): void {
    const template = templates.find((item) => item.key === key) ?? null;
    onChange((current) => ({
      ...current,
      strategyKey: key,
      strategyParams: template ? paramsToForm(template.defaultParams) : {},
    }));
    onPresetChange(null);
    showErrors([]);
  }

  function changeParam(key: string, value: string): void {
    onChange((current) => ({
      ...current,
      strategyParams: { ...current.strategyParams, [key]: value },
    }));
    if (presetId) onPresetChange(null);
  }

  function toggleToken(tokenKey: string): void {
    const token = tokenList.find((item) => item.tokenKey === tokenKey);
    if (!token) return;
    if (!token.enabled && !values.tokenKeys.includes(tokenKey)) return;
    onChange((current) => ({
      ...current,
      tokenKeys: sandboxReplayToggleToken(current.tokenKeys, tokenKey),
    }));
    showErrors([]);
  }

  function loadPreset(preset: SandboxPreset): void {
    const template = templates.find((item) => item.key === preset.strategyKey);
    if (!template) return;
    const presetValues = sandboxV2PresetValues(preset, template);
    onChange((current) => ({ ...current, ...presetValues }));
    onPresetChange(preset);
    showErrors([]);
  }

  function resetSettings(): void {
    onChange((current) => ({
      ...resetSandboxReplaySettings(current),
      name: current.name,
      initialCapitalUsd: current.initialCapitalUsd,
      tokenKeys: current.tokenKeys,
      periodDays: current.periodDays,
      strategyKey: current.strategyKey,
      strategyParams: current.strategyParams,
    }));
    showErrors([]);
  }

  function validationForStep(target: number): string[] {
    const all = validateSandboxReplayForm(values);
    if (target === 2 || target === 3) {
      return all.filter((message) => sandboxV2ValidationStep(message) === target);
    }
    return all;
  }

  function goToStep(target: number): void {
    if (target === step) return;
    onStepChange(Math.max(1, Math.min(4, target)));
    showErrors([]);
  }

  function next(): void {
    const stepErrors = step === 2 || step === 3 ? validationForStep(step) : [];
    if (stepErrors.length > 0) {
      showErrors(stepErrors);
      return;
    }
    goToStep(step + 1);
  }

  async function submit(): Promise<void> {
    const validationErrors = validateSandboxReplayForm(values);
    setErrors(validationErrors);
    setSubmitError(null);
    if (validationErrors.length > 0) {
      const targetStep = Math.min(
        ...validationErrors.map((message) => sandboxV2ValidationStep(message)),
      );
      onStepChange(targetStep);
      return;
    }
    if (summary.blocked || preflightPayload === null || !selectedTemplate) return;

    let strategyParams: Record<string, unknown>;
    try {
      strategyParams = formToParams(selectedTemplate.paramFields, values.strategyParams);
    } catch (cause) {
      setErrors([cause instanceof Error ? cause.message : 'Проверьте параметры стратегии.']);
      return;
    }

    let allowPartial = false;
    if (summary.requiresConfirmation) {
      const accepted = await confirm({
        ...sandboxReplayPartialConfirm(preflight.data),
        cancelLabel: 'Отмена',
      });
      if (!accepted) return;
      allowPartial = true;
    }

    try {
      const created = await createReplay.mutateAsync(
        sandboxReplayCreatePayload(values, {
          allowPartial,
          strategyParams,
          ...(presetId ? { presetId } : {}),
        }),
      );
      setErrors([]);
      setSubmitError(null);
      onCreated(created);
    } catch (error) {
      setSubmitError(sandboxReplayCreateError(error));
    }
  }

  const preflightCard = (
    <div className="sandbox-v2-wizard-card">
      <div className="sandbox-v2-panel-head compact">
        <div>
          <h3>Проверка истории и токенов</h3>
          <p>Свечи 1h и прогрев 180 дней · окно оценки замораживается при запуске</p>
        </div>
        <Badge tone={coverageTone(summary.status)}>
          {summary.status === 'ok'
            ? 'данные готовы'
            : summary.status === 'partial'
              ? 'нужно подтверждение'
              : summary.status === 'unknown'
                ? 'проверка…'
                : 'есть блокеры'}
        </Badge>
      </div>
      {(preflight.data?.coverage.length ?? 0) > 0 ? (
        <div className="sandbox-v2-coverage-grid">
          {preflight.data?.coverage.map((entry) => {
            const token = tokenList.find((item) => item.tokenKey === entry.tokenKey);
            const symbol = token?.symbol ?? entry.tokenKey;
            const percent = Math.min(100, (entry.available / entry.required) * 100);
            const tone =
              entry.gaps > 0 || entry.status === 'missing'
                ? 'danger'
                : entry.status === 'partial' || entry.stale || entry.synthetic
                  ? 'warning'
                  : 'success';
            return (
              <div key={entry.tokenKey} className={`sandbox-v2-coverage-card is-${tone}`}>
                <div className="sandbox-v2-coverage-top">
                  <span className="sandbox-v2-coverage-token">
                    <SandboxV2TokenMonogram symbol={symbol} size="sm" />
                    {symbol}
                  </span>
                  <Badge tone={tone}>
                    {entry.status === 'ok'
                      ? 'полная'
                      : entry.status === 'partial'
                        ? `${Math.round(Math.max(0, entry.available - entry.prefixBars) / 24)} дн.`
                        : entry.status === 'missing'
                          ? 'нет истории'
                          : 'пропуски'}
                  </Badge>
                </div>
                <div className="sandbox-v2-coverage-meta">
                  <span>
                    {entry.available} / {entry.required} свечей
                  </span>
                  <span>{entry.gaps > 0 ? `пропусков ${entry.gaps}` : 'без пропусков'}</span>
                </div>
                <SandboxV2Progress percent={percent} tone={tone} />
              </div>
            );
          })}
        </div>
      ) : null}
      <SandboxV2Notice tone={coverageTone(summary.status)}>
        <b>{summary.label}</b>
        {summary.evaluationBars !== null ? (
          <span className="sandbox-v2-notice-meta"> · окно оценки {summary.evaluationBars} ч</span>
        ) : null}
        {summary.warnings.length > 0 ? (
          <ul className="sandbox-v2-notice-list">
            {summary.warnings.slice(0, 4).map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
      </SandboxV2Notice>
      {preflight.isPending && values.tokenKeys.length > 0 ? (
        <p className="sandbox-v2-help">Проверяю историю 1h…</p>
      ) : null}
      {preflight.isError ? (
        <div className="sandbox-v2-inline-actions">
          <Button variant="secondary" onClick={() => void preflight.refetch()}>
            Повторить проверку
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="sandbox-v2 sandbox-v2--wizard">
      <div className="sandbox-v2-subpage-head">
        <div className="sandbox-v2-subpage-title">
          <Button variant="ghost" className="sandbox-v2-back-btn" onClick={onCancel}>
            <ChevronLeftIcon className="h-4 w-4" />
            Журнал
          </Button>
          <span className="sandbox-v2-breadcrumb-sep">/</span>
          <div>
            <h2 className="sandbox-v2-heading">Новый эксперимент</h2>
            <p className="sandbox-v2-heading-sub">
              Один прогон проверяет одну стратегию на сохранённых свечах 1h. Виртуальные деньги, без
              кошелька и реальных ордеров.
            </p>
          </div>
        </div>
        <div className="sandbox-v2-head-actions">
          <Badge tone="info">historical-paper</Badge>
          <Button variant="ghost" onClick={onCancel}>
            Закрыть
          </Button>
        </div>
      </div>

      <div className="sandbox-v2-wizard">
        <div className="sandbox-v2-wizard-steps" role="tablist" aria-label="Шаги мастера прогона">
          {WIZARD_STEPS.map((label, index) => {
            const n = index + 1;
            const active = step === n;
            const done = step > n;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={active}
                aria-current={active ? 'step' : undefined}
                data-testid={`sandbox-v2-wizard-step-${n}`}
                className={`sandbox-v2-wizard-step ${active ? 'is-active' : ''} ${
                  done ? 'is-done' : ''
                }`}
                onClick={() => goToStep(n)}
              >
                <span className="sandbox-v2-wizard-step-n">
                  {done ? <CheckIcon className="h-3.5 w-3.5" /> : n}
                </span>
                {label}
              </button>
            );
          })}
        </div>

        <div className="sandbox-v2-wizard-body">
          <div className="sandbox-v2-wizard-main">
            {step === 1 ? (
              <>
                <div className="sandbox-v2-wizard-card">
                  <div className="sandbox-v2-panel-head">
                    <div>
                      <h3>Шаг 1 · Стратегия</h3>
                      <p>
                        Один прогон проверяет одну стратегию. Параметры можно изменить до запуска —
                        в отчёт они попадут замороженными.
                      </p>
                    </div>
                    {selectedTemplate ? (
                      <Button variant="ghost" onClick={() => setGuideTemplate(selectedTemplate)}>
                        <OmIcon name="info" className="h-4 w-4" />
                        Что это?
                      </Button>
                    ) : null}
                  </div>

                  {strategies.isPending ? (
                    <LoadingRows rows={3} />
                  ) : strategies.isError ? (
                    <ErrorState
                      message={templatesError ?? 'Не удалось загрузить стратегии'}
                      onRetry={() => void strategies.refetch()}
                    />
                  ) : templates.length === 0 ? (
                    <SandboxV2Notice tone="danger">Стратегии не найдены.</SandboxV2Notice>
                  ) : (
                    <>
                      <div className="sandbox-v2-strategy-grid">
                        {templates.map((template) => {
                          const active = template.key === values.strategyKey;
                          return (
                            <button
                              key={template.key}
                              type="button"
                              aria-pressed={active}
                              data-testid={`sandbox-v2-strategy-${template.key}`}
                              className={`sandbox-v2-strategy-tile ${active ? 'is-active' : ''}`}
                              onClick={() => selectStrategy(template.key)}
                            >
                              <span className="sandbox-v2-strategy-icon">
                                <OmIcon name={strategyIcon(template.icon)} />
                              </span>
                              <span className="sandbox-v2-strategy-copy">
                                <b>{template.name}</b>
                                <small>{template.description}</small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {selectedTemplate ? (
                        <div className="sandbox-v2-strategy-params">
                          <div className="sandbox-v2-params-title">Параметры стратегии</div>
                          <SandboxV2ParamFields
                            template={selectedTemplate}
                            values={values.strategyParams}
                            onChange={changeParam}
                          />
                        </div>
                      ) : null}
                    </>
                  )}
                </div>

                <div className="sandbox-v2-wizard-card">
                  <div className="sandbox-v2-panel-head compact">
                    <div>
                      <h3>Готовые пресеты</h3>
                      <p>Загрузить сохранённые параметры в конструктор</p>
                    </div>
                    <Button variant="ghost" onClick={() => setPresetEditorOpen(true)}>
                      Новый пресет
                    </Button>
                  </div>
                  {presets.isPending ? (
                    <LoadingRows rows={2} />
                  ) : presets.isError ? (
                    <SandboxV2Notice
                      tone="danger"
                      action={
                        <Button variant="secondary" onClick={() => void presets.refetch()}>
                          Повторить
                        </Button>
                      }
                    >
                      {toRussianError(presets.error, 'Не удалось загрузить пресеты')}
                    </SandboxV2Notice>
                  ) : (presets.data?.presets ?? EMPTY_PRESETS).length === 0 ? (
                    <p className="sandbox-v2-help">
                      Сохранённых пресетов пока нет. Создайте новый пресет или настройте параметры
                      вручную.
                    </p>
                  ) : (
                    <div className="sandbox-v2-wizard-presets">
                      {(presets.data?.presets ?? EMPTY_PRESETS).map((preset) => {
                        const template = templates.find((item) => item.key === preset.strategyKey);
                        const active = presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            className={`sandbox-v2-wizard-preset ${active ? 'is-active' : ''}`}
                            data-testid={`sandbox-v2-wizard-preset-${preset.id}`}
                            onClick={() => loadPreset(preset)}
                          >
                            <span className="sandbox-v2-wizard-preset-top">
                              <b>{preset.name}</b>
                              <Badge tone={sandboxV2PresetStatusTones[preset.status]}>
                                {sandboxV2PresetStatusLabels[preset.status]}
                              </Badge>
                            </span>
                            <span className="sandbox-v2-wizard-preset-sub">
                              {template?.name ?? preset.strategyKey} ·{' '}
                              {Object.values(preset.params)
                                .slice(0, 2)
                                .map((value) => String(value))
                                .join(' · ')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="sandbox-v2-wizard-card">
                  <div className="sandbox-v2-panel-head">
                    <div>
                      <div className="sandbox-v2-step-kicker">Шаг 2 · Токены</div>
                      <h3>Токены прогона</h3>
                      <p>До 3 токенов из вселенной песочницы · только «Избранное» с контрактом</p>
                    </div>
                    <span className="sandbox-v2-count-badge">
                      Выбрано: {values.tokenKeys.length} из 3
                    </span>
                  </div>
                  {tokens.isPending ? (
                    <LoadingRows rows={2} />
                  ) : tokens.isError ? (
                    <ErrorState
                      message={toRussianError(
                        tokens.error,
                        'Не удалось загрузить токены песочницы',
                      )}
                      onRetry={() => void tokens.refetch()}
                    />
                  ) : tokenList.length === 0 ? (
                    <SandboxV2Notice
                      tone="warning"
                      action={
                        <Button variant="secondary" onClick={onOpenTokens}>
                          Открыть токены песочницы
                        </Button>
                      }
                    >
                      В песочнице пока нет токенов. Добавьте токен из «Избранного», чтобы выбрать
                      его для прогона.
                    </SandboxV2Notice>
                  ) : (
                    <div className="sandbox-v2-token-options">
                      {tokenList.map((token) => {
                        const checked = values.tokenKeys.includes(token.tokenKey);
                        const atLimit = values.tokenKeys.length >= 3 && !checked;
                        const disabled = (!token.enabled && !checked) || atLimit;
                        const cov = coverageByKey.get(token.tokenKey);
                        const badge = sandboxCoverageBadge(cov);
                        return (
                          <button
                            key={token.id}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            disabled={disabled}
                            data-testid={`sandbox-v2-token-option-${token.symbol}`}
                            className={`sandbox-v2-token-option ${checked ? 'is-selected' : ''} ${
                              disabled ? 'is-disabled' : ''
                            }`}
                            onClick={() => toggleToken(token.tokenKey)}
                          >
                            <SandboxV2TokenMonogram symbol={token.symbol} size="lg" />
                            <span className="sandbox-v2-token-option-copy">
                              <b>{token.symbol}</b>
                              <small>
                                {token.name} · {chainLabel(token.chain)}
                              </small>
                            </span>
                            <span className="sandbox-v2-token-option-meta">
                              <Badge tone={badge.tone}>{badge.label}</Badge>
                              <span className="sandbox-v2-option-check" aria-hidden="true">
                                {checked ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="sandbox-v2-token-options-foot">
                    <span className="sandbox-v2-help">
                      Нужен новый токен? Добавьте его из «Избранного».
                    </span>
                    <Button variant="ghost" onClick={onOpenTokens}>
                      Токены песочницы
                      <ChevronRightIcon className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {preflightCard}
                <SandboxV2Notice tone="neutral">
                  <b>Как читать покрытие.</b> Для прогона нужен прогрев 180 дней (4 320 свечей 1h)
                  плюс окно оценки. Если истории меньше, доступно сокращённое окно — его нужно
                  подтвердить перед запуском. Пропуски внутри окна блокируют прогон.
                </SandboxV2Notice>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <div className="sandbox-v2-wizard-card">
                  <div className="sandbox-v2-panel-head">
                    <div>
                      <h3>Шаг 3 · Период, капитал и название</h3>
                      <p>
                        Окно оценки — только период, в котором считаются сделки и метрики. Свечи до
                        него используются как прогрев и в отчёт не входят.
                      </p>
                    </div>
                  </div>
                  <div className="sandbox-v2-field-grid">
                    <label className="sandbox-v2-field">
                      <span className="sandbox-v2-field-label">
                        Название прогона <small>до 80 символов</small>
                      </span>
                      <Input
                        aria-label="Название прогона"
                        value={values.name}
                        maxLength={80}
                        placeholder="Например, BTC и ETH за 90 дней"
                        onChange={(event) => update('name', event.target.value)}
                      />
                    </label>
                    <label className="sandbox-v2-field">
                      <span className="sandbox-v2-field-label">Начальный капитал</span>
                      <span className="sandbox-v2-field-control">
                        <Input
                          className="ui2-unit-input"
                          aria-label="Начальный капитал"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          value={values.initialCapitalUsd}
                          onChange={(event) => update('initialCapitalUsd', event.target.value)}
                        />
                        <span className="sandbox-v2-field-unit">USD</span>
                      </span>
                      <span className="sandbox-v2-field-help">
                        Виртуальные деньги, по умолчанию $1 000
                      </span>
                    </label>
                  </div>
                  <div className="sandbox-v2-period-block">
                    <div className="sandbox-v2-field-label">Период окна оценки</div>
                    <div className="sandbox-v2-period-grid">
                      {[
                        { days: 30 as const, note: '720 баров · быстрый тест' },
                        { days: 90 as const, note: '2 160 баров · баланс' },
                        { days: 180 as const, note: '4 320 баров · полный цикл' },
                      ].map((period) => {
                        const active = values.periodDays === period.days;
                        return (
                          <button
                            key={period.days}
                            type="button"
                            aria-pressed={active}
                            data-testid={`sandbox-v2-period-${period.days}`}
                            className={`sandbox-v2-period-card ${active ? 'is-active' : ''}`}
                            onClick={() => update('periodDays', period.days)}
                          >
                            <b>{period.days} дней</b>
                            <small>{period.note}</small>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <SandboxV2Notice tone="neutral">
                  <b>Окно оценки:</b>{' '}
                  {summary.fromTime && summary.toTime
                    ? `${formatDate(summary.fromTime)} — ${formatDate(summary.toTime)} · ${sandboxReplayPeriodLabel(values.periodDays)}`
                    : 'будет рассчитано после выбора токенов'}{' '}
                  · начальный капитал — виртуальные деньги, не связанные с реальным счётом.
                </SandboxV2Notice>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <div className="sandbox-v2-wizard-card">
                  <div className="sandbox-v2-panel-head">
                    <div>
                      <h3>Шаг 4 · Издержки и запуск</h3>
                      <p>
                        Paper settings применяются только к этому прогону и замораживаются при
                        постановке в очередь.
                      </p>
                    </div>
                    <Button variant="ghost" onClick={resetSettings}>
                      Сбросить настройки
                    </Button>
                  </div>
                  <div className="sandbox-v2-settings-grid">
                    {sandboxReplaySettingFields.map((field) => (
                      <label key={field.key} className="sandbox-v2-field">
                        <span className="sandbox-v2-field-label">
                          {field.label}
                          {field.suffix ? <small>{field.suffix}</small> : null}
                        </span>
                        <span className="sandbox-v2-field-control">
                          <Input
                            className={field.suffix ? 'ui2-unit-input' : undefined}
                            aria-label={field.label}
                            type="number"
                            inputMode={field.integer ? 'numeric' : 'decimal'}
                            min={field.min}
                            max={field.max}
                            step={field.step ?? (field.integer ? 1 : 'any')}
                            value={values[field.key as SandboxSettingKey]}
                            onChange={(event) =>
                              update(field.key as SandboxSettingKey, event.target.value)
                            }
                          />
                          {field.suffix ? (
                            <span className="sandbox-v2-field-unit">{field.suffix}</span>
                          ) : null}
                        </span>
                        <span className="sandbox-v2-field-help">{field.hint}</span>
                      </label>
                    ))}
                  </div>
                </div>
                {preflightCard}
              </>
            ) : null}
          </div>

          <aside className="sandbox-v2-passport">
            <div className="sandbox-v2-passport-head">
              <h3>Паспорт эксперимента</h3>
              <Badge tone="info">{selectedTemplate?.name ?? 'Стратегия'}</Badge>
            </div>
            <dl className="sandbox-v2-passport-rows">
              <div>
                <dt>Название</dt>
                <dd>{values.name.trim() || '—'}</dd>
              </div>
              <div>
                <dt>Стратегия</dt>
                <dd>{selectedTemplate?.name ?? '—'}</dd>
              </div>
              <div>
                <dt>Токены</dt>
                <dd className="sandbox-v2-passport-chips">
                  {values.tokenKeys.length > 0
                    ? values.tokenKeys.map((tokenKey) => (
                        <SandboxV2TokenChip
                          key={tokenKey}
                          symbol={
                            tokenList.find((token) => token.tokenKey === tokenKey)?.symbol ??
                            tokenKey
                          }
                          size="sm"
                        />
                      ))
                    : 'не выбраны'}
                </dd>
              </div>
              <div>
                <dt>Окно оценки</dt>
                <dd>
                  {sandboxReplayPeriodLabel(values.periodDays)}
                  {summary.evaluationBars !== null ? ` · ${summary.evaluationBars} ч` : ''}
                </dd>
              </div>
              <div>
                <dt>Даты окна</dt>
                <dd>
                  {summary.fromTime && summary.toTime
                    ? `${formatDate(summary.fromTime)} — ${formatDate(summary.toTime)}`
                    : '—'}
                </dd>
              </div>
              <div>
                <dt>Капитал</dt>
                <dd className="sandbox-v2-mono">{formatUsd(values.initialCapitalUsd)}</dd>
              </div>
              <div>
                <dt>Комиссия / слиппедж</dt>
                <dd className="sandbox-v2-mono">
                  {values.feeBps} / {values.slippageBps} bps
                </dd>
              </div>
              <div>
                <dt>Резерв кэша</dt>
                <dd className="sandbox-v2-mono">
                  {values.cashBufferPct}% · до {values.maxPositions} позиций
                </dd>
              </div>
              {presetName ? (
                <div>
                  <dt>Источник</dt>
                  <dd>{presetName}</dd>
                </div>
              ) : null}
            </dl>

            <SandboxV2Notice tone={coverageTone(summary.status)}>
              <b>{summary.label}</b>
              {summary.warnings.length > 0 ? (
                <ul className="sandbox-v2-notice-list">
                  {summary.warnings.slice(0, 2).map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </SandboxV2Notice>

            {errors.length > 0 ? (
              <div className="sandbox-v2-inline-error" role="alert">
                <ul>
                  {errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {submitError ? (
              <div className="sandbox-v2-inline-error" role="alert">
                {submitError}
              </div>
            ) : null}

            <Button
              data-testid="sandbox-v2-launch"
              className="sandbox-v2-launch-btn"
              onClick={() => void submit()}
              disabled={createDisabled}
              title={summary.blocked ? summary.label : undefined}
            >
              {launchLabel}
            </Button>
            <p className="sandbox-v2-help sandbox-v2-passport-foot">
              Очередь: 1 worker · отчёт появится автоматически
            </p>
          </aside>
        </div>

        <div className="sandbox-v2-wizard-foot">
          <Button variant="ghost" onClick={onCancel}>
            Отмена
          </Button>
          <div className="sandbox-v2-wizard-foot-right">
            {step > 1 ? (
              <Button variant="secondary" onClick={() => goToStep(step - 1)}>
                <ChevronLeftIcon className="h-4 w-4" />
                Назад
              </Button>
            ) : null}
            {step < 4 ? (
              <Button data-testid="sandbox-v2-wizard-next" onClick={next}>
                Далее
                <ChevronRightIcon className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                data-testid="sandbox-v2-launch-footer"
                onClick={() => void submit()}
                disabled={createDisabled}
              >
                {launchLabel}
              </Button>
            )}
          </div>
        </div>
      </div>

      {guideTemplate ? (
        <Drawer
          open
          onClose={() => setGuideTemplate(null)}
          title={guideTemplate.name}
          description={`Встроенная стратегия · ${guideTemplate.kind === 'custom' ? 'пользовательская' : 'системная'}`}
          size="lg"
          footer={
            <Button variant="secondary" onClick={() => setGuideTemplate(null)}>
              Понятно
            </Button>
          }
        >
          <div className="sandbox-v2-guide">
            <section>
              <h4>Что это</h4>
              <p>{guideTemplate.description}</p>
            </section>
            <section>
              <h4>Как работает</h4>
              <p>{guideTemplate.guide}</p>
            </section>
            <section>
              <h4>Когда лучше использовать</h4>
              <p>{guideTemplate.bestFor}</p>
            </section>
            <section className="sandbox-v2-guide-risk">
              <h4>Риски</h4>
              <p>{guideTemplate.risks}</p>
            </section>
            <section>
              <h4>Параметры по умолчанию</h4>
              <div className="sandbox-v2-guide-params">
                {guideTemplate.paramFields.map((field) => (
                  <div key={field.key}>
                    <span>{field.label}</span>
                    <b>
                      {String(guideTemplate.defaultParams[field.key] ?? '—')}
                      {field.unit ? ` ${field.unit}` : ''}
                    </b>
                  </div>
                ))}
              </div>
            </section>
            <p className="sandbox-v2-help">
              Стратегия встроена в приложение и не редактируется. Числовые параметры задаются
              отдельно для каждого пресета, робота и исторического прогона.
            </p>
          </div>
        </Drawer>
      ) : null}

      {presetEditorOpen ? (
        <SandboxPresetEditorDrawer
          key="new-preset-from-wizard"
          editing={null}
          templates={templates}
          templatesPending={strategies.isPending}
          templatesError={templatesError}
          onRetryTemplates={() => void strategies.refetch()}
          onClose={() => setPresetEditorOpen(false)}
          onSaved={(saved) => {
            setPresetEditorOpen(false);
            loadPreset(saved);
          }}
        />
      ) : null}
    </div>
  );
}
