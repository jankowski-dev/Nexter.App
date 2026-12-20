import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { ChevronLeftIcon, PlayIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { useEffect, useState } from 'react';
import type { BotStrategyTemplate, SandboxPreset, SandboxPresetStatus } from '@nexter/contracts';
import { formToParams, paramsToForm } from '../testing/strategy-params';
import {
  useArchiveSandboxPreset,
  useCreateSandboxPreset,
  usePromoteSandboxPreset,
  useSandboxPresets,
  useSandboxStrategies,
  useUpdateSandboxPreset,
} from './sandbox-hooks';
import {
  sandboxV2PresetParamEntries,
  sandboxV2PresetStatusLabels,
  sandboxV2PresetStatusTones,
} from './sandbox-v2-helpers';
import { SandboxV2Notice, SandboxV2ParamFields, type SandboxV2Tone } from './sandbox-v2-ui';

const EMPTY_TEMPLATES: BotStrategyTemplate[] = [];

interface PresetFormState {
  name: string;
  strategyKey: string;
  params: Record<string, string>;
}

function initialPresetForm(
  editing: SandboxPreset | null,
  templates: readonly BotStrategyTemplate[],
): PresetFormState {
  if (editing) {
    return {
      name: editing.name,
      strategyKey: editing.strategyKey,
      params: paramsToForm(editing.params),
    };
  }
  const template = templates[0];
  return {
    name: '',
    strategyKey: template?.key ?? '',
    params: template ? paramsToForm(template.defaultParams) : {},
  };
}

export function SandboxPresetEditorDrawer({
  editing,
  templates,
  templatesPending = false,
  templatesError = null,
  onRetryTemplates,
  onClose,
  onSaved,
  onRun,
}: {
  editing: SandboxPreset | null;
  templates: readonly BotStrategyTemplate[];
  templatesPending?: boolean;
  templatesError?: string | null;
  onRetryTemplates?: () => void;
  onClose: () => void;
  onSaved: (preset: SandboxPreset) => void;
  onRun?: (preset: SandboxPreset) => void;
}) {
  const createPreset = useCreateSandboxPreset();
  const updatePreset = useUpdateSandboxPreset();
  const [form, setForm] = useState<PresetFormState>(() => initialPresetForm(editing, templates));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (form.strategyKey) return;
    const template = templates[0];
    if (!template) return;
    setForm((current) => ({
      ...current,
      strategyKey: template.key,
      params: paramsToForm(template.defaultParams),
    }));
  }, [form.strategyKey, templates]);

  const selectedTemplate = templates.find((template) => template.key === form.strategyKey) ?? null;
  const pending = createPreset.isPending || updatePreset.isPending;

  function changeStrategy(key: string): void {
    const template = templates.find((item) => item.key === key) ?? null;
    setForm((current) => ({
      ...current,
      strategyKey: key,
      params: template ? paramsToForm(template.defaultParams) : {},
    }));
  }

  async function save(): Promise<void> {
    if (!selectedTemplate) {
      setError('Выберите стратегию.');
      return;
    }
    const name = form.name.trim();
    if (!name) {
      setError('Укажите название пресета.');
      return;
    }

    let params: Record<string, unknown>;
    try {
      params = formToParams(selectedTemplate.paramFields, form.params);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Проверьте параметры стратегии.');
      return;
    }

    setError(null);
    try {
      const saved = editing
        ? await updatePreset.mutateAsync({ id: editing.id, body: { name, params } })
        : await createPreset.mutateAsync({
            name,
            strategyKey: selectedTemplate.key,
            params,
          });
      onSaved(saved);
    } catch (cause) {
      setError(toRussianError(cause, 'Не удалось сохранить пресет'));
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? 'Пресет стратегии' : 'Новый пресет'}
      description="Параметры проверяются тем же Zod-контрактом, что и прогон. Стратегия после создания не меняется."
      size="lg"
      panelClassName="sandbox-v2-preset-drawer"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Отмена
          </Button>
          {editing && editing.status !== 'archived' && onRun ? (
            <Button variant="secondary" onClick={() => onRun(editing)} disabled={pending}>
              <PlayIcon className="h-4 w-4" />
              Запустить прогон
            </Button>
          ) : null}
          <Button onClick={() => void save()} disabled={pending || !selectedTemplate}>
            {editing ? 'Сохранить' : 'Создать'}
          </Button>
        </>
      }
    >
      <div className="sandbox-v2-drawer-form">
        <div className="sandbox-v2-form-section">
          <div className="sandbox-v2-form-section-head">
            <div>
              <div className="sandbox-v2-form-section-title">Пресет стратегии</div>
              <div className="sandbox-v2-form-section-sub">
                Одна стратегия и один набор параметров
              </div>
            </div>
            {editing ? (
              <Badge tone={sandboxV2PresetStatusTones[editing.status]}>
                {sandboxV2PresetStatusLabels[editing.status]}
              </Badge>
            ) : (
              <Badge tone="info">Черновик</Badge>
            )}
          </div>
          <div className="sandbox-v2-field-grid">
            <label className="sandbox-v2-field">
              <span className="sandbox-v2-field-label">
                Название <small>до 80 символов</small>
              </span>
              <Input
                aria-label="Название пресета"
                value={form.name}
                maxLength={80}
                placeholder="Например, Импульс BTC 5/20"
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </label>
            <label className="sandbox-v2-field">
              <span className="sandbox-v2-field-label">
                Стратегия <small>{editing ? 'нельзя сменить' : 'замораживается в пресете'}</small>
              </span>
              <Select
                aria-label="Стратегия пресета"
                value={form.strategyKey}
                disabled={Boolean(editing) || templates.length === 0}
                onChange={(event) => changeStrategy(event.target.value)}
              >
                {templates.map((template) => (
                  <option key={template.key} value={template.key}>
                    {template.name}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </div>

        <div className="sandbox-v2-form-section">
          <div className="sandbox-v2-form-section-head">
            <div>
              <div className="sandbox-v2-form-section-title">Параметры стратегии</div>
              <div className="sandbox-v2-form-section-sub">
                {selectedTemplate?.description ?? 'Загружаю стратегии…'}
              </div>
            </div>
          </div>
          {templatesPending ? (
            <LoadingRows rows={3} />
          ) : templatesError ? (
            <SandboxV2Notice
              tone="danger"
              action={
                onRetryTemplates ? (
                  <Button variant="secondary" onClick={onRetryTemplates}>
                    Повторить
                  </Button>
                ) : undefined
              }
            >
              {templatesError}
            </SandboxV2Notice>
          ) : selectedTemplate ? (
            <SandboxV2ParamFields
              template={selectedTemplate}
              values={form.params}
              onChange={(key, value) =>
                setForm((current) => ({
                  ...current,
                  params: { ...current.params, [key]: value },
                }))
              }
            />
          ) : (
            <p className="sandbox-v2-help">Выберите стратегию.</p>
          )}
        </div>

        {error ? <SandboxV2Notice tone="danger">{error}</SandboxV2Notice> : null}
      </div>
    </Drawer>
  );
}

export function SandboxV2Library({
  onBack,
  onRunPreset,
}: {
  onBack: () => void;
  onRunPreset: (preset: SandboxPreset, template: BotStrategyTemplate) => void;
}) {
  const confirm = useConfirm();
  const presets = useSandboxPresets({ includeArchived: true });
  const strategies = useSandboxStrategies();
  const promotePreset = usePromoteSandboxPreset();
  const archivePreset = useArchiveSandboxPreset();

  const [includeArchived, setIncludeArchived] = useState(false);
  const [editor, setEditor] = useState<{ editing: SandboxPreset | null } | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  useAutoDismissNotice(
    notice?.tone === 'success' ? notice.text : null,
    () => setNotice(null),
    8000,
  );

  const templates = strategies.data?.data ?? EMPTY_TEMPLATES;
  const allPresets = presets.data?.presets ?? [];
  const activeCount = allPresets.filter((preset) => preset.status !== 'archived').length;
  const archivedCount = allPresets.length - activeCount;
  const visible = allPresets.filter((preset) => includeArchived || preset.status !== 'archived');
  const pending = promotePreset.isPending || archivePreset.isPending;
  const templatesError = strategies.isError
    ? toRussianError(strategies.error, 'Не удалось загрузить стратегии')
    : null;

  async function promote(preset: SandboxPreset): Promise<void> {
    setNotice(null);
    try {
      await promotePreset.mutateAsync({ id: preset.id });
      setNotice({
        text: `«${preset.name}» добавлен в список стратегий роботов.`,
        tone: 'success',
      });
    } catch (error) {
      setNotice({
        text: toRussianError(error, 'Не удалось продвинуть пресет'),
        tone: 'danger',
      });
    }
  }

  async function archive(preset: SandboxPreset): Promise<void> {
    const accepted = await confirm({
      title: 'Отправить пресет в архив?',
      description: `«${preset.name}» скроется из активной библиотеки. Параметры и связь с прогонами сохранятся.`,
      confirmLabel: 'В архив',
      cancelLabel: 'Отмена',
      variant: 'danger',
    });
    if (!accepted) return;
    setNotice(null);
    try {
      await archivePreset.mutateAsync(preset.id);
      setNotice({ text: `«${preset.name}» отправлен в архив.`, tone: 'success' });
    } catch (error) {
      setNotice({
        text: toRussianError(error, 'Не удалось архивировать пресет'),
        tone: 'danger',
      });
    }
  }

  function templateFor(preset: SandboxPreset): BotStrategyTemplate | undefined {
    return templates.find((template) => template.key === preset.strategyKey);
  }

  return (
    <div className="sandbox-v2 sandbox-v2--library">
      <div className="sandbox-v2-subpage-head">
        <div className="sandbox-v2-subpage-title">
          <Button variant="ghost" className="sandbox-v2-back-btn" onClick={onBack}>
            <ChevronLeftIcon className="h-4 w-4" />
            Журнал
          </Button>
          <span className="sandbox-v2-breadcrumb-sep">/</span>
          <div>
            <h2 className="sandbox-v2-heading">Библиотека стратегий</h2>
            <p className="sandbox-v2-heading-sub">
              Пресет — одна стратегия и один набор параметров. Пресет можно прогнать и продвинуть в
              роботов после завершения прогона.
            </p>
          </div>
        </div>
        <div className="sandbox-v2-head-actions">
          <Button variant="secondary" onClick={() => setEditor({ editing: null })}>
            Новый пресет
          </Button>
        </div>
      </div>

      <div className="sandbox-v2-library-toolbar">
        <div className="sandbox-v2-library-counts">
          <Badge tone="info">{activeCount} активных</Badge>
          <Badge tone="neutral">{archivedCount} в архиве</Badge>
        </div>
        <span className="sandbox-v2-archive-toggle">
          <Switch
            checked={includeArchived}
            onChange={setIncludeArchived}
            label="Показывать архивные пресеты"
          />
          <span>Показать архив</span>
        </span>
      </div>

      {notice ? <SandboxV2Notice tone={notice.tone}>{notice.text}</SandboxV2Notice> : null}
      {templatesError ? (
        <SandboxV2Notice
          tone="danger"
          action={
            <Button variant="secondary" onClick={() => void strategies.refetch()}>
              Повторить
            </Button>
          }
        >
          {templatesError}
        </SandboxV2Notice>
      ) : null}

      {presets.isPending ? (
        <LoadingRows rows={4} />
      ) : presets.isError ? (
        <ErrorState
          message={toRussianError(presets.error, 'Не удалось загрузить пресеты')}
          onRetry={() => void presets.refetch()}
        />
      ) : visible.length === 0 ? (
        <Card className="sandbox-v2-empty">
          <CardTitle>
            {allPresets.length === 0 ? 'Пресетов пока нет' : 'В библиотеке нет активных пресетов'}
          </CardTitle>
          <CardDescription>
            Создайте вариант стратегии с набором параметров, прогоните его на истории и продвиньте в
            роботов.
          </CardDescription>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => setEditor({ editing: null })}>Новый пресет</Button>
            {allPresets.length > 0 && !includeArchived ? (
              <Button variant="secondary" onClick={() => setIncludeArchived(true)}>
                Показать архив
              </Button>
            ) : null}
          </div>
        </Card>
      ) : (
        <div className="sandbox-v2-preset-list">
          {visible.map((preset) => {
            const template = templateFor(preset);
            const active = preset.status !== 'archived';
            const entries = template
              ? sandboxV2PresetParamEntries(preset, template)
              : Object.entries(preset.params).map(([key, value]) => ({
                  key,
                  label: key,
                  value: String(value),
                }));
            const status = preset.status as SandboxPresetStatus;
            const tone: SandboxV2Tone =
              sandboxV2PresetStatusTones[status] === 'info'
                ? 'sky'
                : sandboxV2PresetStatusTones[status];
            return (
              <Card
                key={preset.id}
                className={`sandbox-v2-preset-card ${active ? '' : 'is-archived'}`}
                data-testid={`sandbox-v2-preset-${preset.id}`}
              >
                <div className="sandbox-v2-preset-main">
                  <div className="sandbox-v2-preset-info">
                    <div className="sandbox-v2-preset-title-line">
                      <h3>{preset.name}</h3>
                      <Badge tone={sandboxV2PresetStatusTones[status]}>
                        {sandboxV2PresetStatusLabels[status]}
                      </Badge>
                      {active ? null : <Badge tone="neutral">Архив</Badge>}
                    </div>
                    <div className="sandbox-v2-preset-meta">
                      {template?.name ?? preset.strategyKey} · v{preset.strategyVersion} · создан{' '}
                      {formatDateTime(preset.createdAt)}
                    </div>
                    <div className="sandbox-v2-param-chips">
                      {entries.map((entry) => (
                        <span key={entry.key} className={`sandbox-v2-param-chip is-${tone}`}>
                          <small>{entry.label}</small>
                          {entry.value}
                        </span>
                      ))}
                    </div>
                  </div>
                  {active ? (
                    <div className="sandbox-v2-preset-actions">
                      <Button
                        variant="secondary"
                        onClick={() => template && onRunPreset(preset, template)}
                        disabled={!template}
                        title={template ? undefined : 'Стратегия ещё не загружена'}
                      >
                        <PlayIcon className="h-4 w-4" />
                        Прогон
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => setEditor({ editing: preset })}
                        disabled={pending}
                      >
                        Изменить
                      </Button>
                      {preset.status !== 'promoted' ? (
                        <Button
                          onClick={() => void promote(preset)}
                          disabled={pending || !template}
                        >
                          В роботы
                        </Button>
                      ) : null}
                      <Button
                        variant="danger"
                        onClick={() => void archive(preset)}
                        disabled={pending}
                      >
                        В архив
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {editor ? (
        <SandboxPresetEditorDrawer
          key={editor.editing?.id ?? 'new-preset'}
          editing={editor.editing}
          templates={templates}
          templatesPending={strategies.isPending}
          templatesError={templatesError}
          onRetryTemplates={() => void strategies.refetch()}
          onClose={() => setEditor(null)}
          onSaved={() => {
            const updated = Boolean(editor.editing);
            setEditor(null);
            setNotice({ text: updated ? 'Пресет обновлён.' : 'Пресет создан.', tone: 'success' });
          }}
          onRun={(preset) => {
            const template = templateFor(preset);
            setEditor(null);
            if (template) onRunPreset(preset, template);
          }}
        />
      ) : null}
    </div>
  );
}
