import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchBotStrategies } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { BotStrategyTemplate, SandboxPreset, SandboxPresetStatus } from '@nexter/contracts';
import {
  useArchiveSandboxPreset,
  useCreateSandboxPreset,
  usePromoteSandboxPreset,
  useSandboxPresets,
  useUpdateSandboxPreset,
} from './sandbox-hooks';
import { StrategyParamInputs } from '../testing/strategy-param-inputs';
import { formToParams, paramsToForm } from '../testing/strategy-params';

const statusLabels: Record<SandboxPresetStatus, string> = {
  draft: 'Черновик',
  testing: 'Тестируется',
  promising: 'Перспективная',
  promoted: 'В роботах',
  archived: 'Архив',
};

const statusTones: Record<
  SandboxPresetStatus,
  'neutral' | 'success' | 'warning' | 'danger' | 'info'
> = {
  draft: 'neutral',
  testing: 'info',
  promising: 'warning',
  promoted: 'success',
  archived: 'neutral',
};

interface FormState {
  name: string;
  strategyKey: string;
  params: Record<string, string>;
}

function emptyForm(template?: BotStrategyTemplate): FormState {
  return {
    name: '',
    strategyKey: template?.key ?? '',
    params: template ? paramsToForm(template.defaultParams) : {},
  };
}

export function SandboxStrategiesTab() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<SandboxPreset | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useAutoDismissNotice(notice, () => setNotice(null), 8000);

  const strategies = useQuery({
    queryKey: ['trading-bot-strategies'],
    queryFn: fetchBotStrategies,
    staleTime: 5 * 60_000,
  });
  const presets = useSandboxPresets({ includeArchived });
  const createPreset = useCreateSandboxPreset();
  const updatePreset = useUpdateSandboxPreset();
  const promotePreset = usePromoteSandboxPreset();
  const archivePreset = useArchiveSandboxPreset();

  const templates = strategies.data?.data ?? [];
  const selectedTemplate = templates.find((template) => template.key === form.strategyKey) ?? null;
  const pending =
    createPreset.isPending ||
    updatePreset.isPending ||
    promotePreset.isPending ||
    archivePreset.isPending;

  useEffect(() => {
    if (!selectedTemplate || Object.keys(form.params).length > 0) return;
    setForm((current) => ({
      ...current,
      params: paramsToForm(selectedTemplate.defaultParams),
    }));
  }, [selectedTemplate, form.params]);

  function openCreate(): void {
    setEditing(null);
    setError(null);
    setForm(emptyForm(templates[0]));
    setDrawerOpen(true);
  }

  function openEdit(preset: SandboxPreset): void {
    setEditing(preset);
    setError(null);
    setForm({
      name: preset.name,
      strategyKey: preset.strategyKey,
      params: paramsToForm(preset.params),
    });
    setDrawerOpen(true);
  }

  function changeStrategy(key: string): void {
    const template = templates.find((item) => item.key === key);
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
    if (form.name.trim().length === 0) {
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
      if (editing) {
        await updatePreset.mutateAsync({
          id: editing.id,
          body: { name: form.name.trim(), params },
        });
        setNotice('Пресет обновлён.');
      } else {
        await createPreset.mutateAsync({
          name: form.name.trim(),
          strategyKey: selectedTemplate.key,
          params,
        });
        setNotice('Пресет создан.');
      }
      setDrawerOpen(false);
    } catch (cause) {
      setError(toRussianError(cause, 'Не удалось сохранить пресет'));
    }
  }

  async function promote(preset: SandboxPreset): Promise<void> {
    setNotice(null);
    try {
      await promotePreset.mutateAsync({ id: preset.id });
      setNotice(`«${preset.name}» добавлен в список стратегий роботов.`);
    } catch (cause) {
      setNotice(toRussianError(cause, 'Не удалось продвинуть пресет'));
    }
  }

  async function archive(preset: SandboxPreset): Promise<void> {
    setNotice(null);
    try {
      await archivePreset.mutateAsync(preset.id);
      setNotice(`«${preset.name}» отправлен в архив.`);
    } catch (cause) {
      setNotice(toRussianError(cause, 'Не удалось архивировать пресет'));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Стратегии</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Одна стратегия — один набор параметров. Пресет можно прогнать в историческом журнале и
            продвинуть в роботов после завершённого прогона.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            className="h-8 px-2 text-xs"
            onClick={() => setIncludeArchived((value) => !value)}
          >
            {includeArchived ? 'Скрыть архив' : 'Показать архив'}
          </Button>
          <Button onClick={openCreate}>Новый пресет</Button>
        </div>
      </div>

      {notice ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-700">
          {notice}
        </div>
      ) : null}

      {presets.isPending ? (
        <LoadingRows rows={4} />
      ) : presets.isError ? (
        <ErrorState
          message={toRussianError(presets.error, 'Не удалось загрузить пресеты')}
          onRetry={() => void presets.refetch()}
        />
      ) : presets.data.presets.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600">
            Пресетов пока нет. Создайте вариант стратегии, прогоните его и продвиньте в роботов.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {presets.data.presets.map((preset) => {
            const template = templates.find((item) => item.key === preset.strategyKey);
            return (
              <Card key={preset.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-zinc-900">{preset.name}</span>
                      <Badge tone={statusTones[preset.status]}>{statusLabels[preset.status]}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {template?.name ?? preset.strategyKey} · v{preset.strategyVersion} · создан{' '}
                      {formatDateTime(preset.createdAt)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(preset.params).map(([key, value]) => (
                        <span
                          key={key}
                          className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600"
                        >
                          {key}={String(value)}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    {preset.status !== 'archived' ? (
                      <>
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => openEdit(preset)}
                          disabled={pending}
                        >
                          Изменить
                        </Button>
                        {preset.status !== 'promoted' ? (
                          <Button
                            className="h-8 px-2 text-xs"
                            onClick={() => void promote(preset)}
                            disabled={pending}
                          >
                            В роботы
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs text-red-700 hover:bg-red-50"
                          onClick={() => void archive(preset)}
                          disabled={pending}
                        >
                          В архив
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? 'Пресет стратегии' : 'Новый пресет'}
        description="Параметры проверяются тем же Zod-контрактом, что и прогон."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawerOpen(false)}>
              Отмена
            </Button>
            <Button onClick={() => void save()} disabled={pending || !selectedTemplate}>
              {editing ? 'Сохранить' : 'Создать'}
            </Button>
          </>
        }
      >
        <label className="block text-sm text-zinc-600">
          Название
          <Input
            className="mt-1"
            value={form.name}
            maxLength={80}
            placeholder="Например, Momentum BSC 5/20"
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
          />
        </label>

        <label className="mt-4 block text-sm text-zinc-600">
          Стратегия
          <Select
            className="mt-1"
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

        {selectedTemplate ? (
          <div className="mt-4">
            <h3 className="mb-2 text-sm font-medium text-zinc-700">Параметры</h3>
            <StrategyParamInputs
              template={selectedTemplate}
              values={form.params}
              onChange={(key, value) =>
                setForm((current) => ({
                  ...current,
                  params: { ...current.params, [key]: value },
                }))
              }
            />
          </div>
        ) : strategies.isPending ? (
          <p className="mt-4 text-xs text-zinc-500">Загружаю стратегии…</p>
        ) : null}

        {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      </Drawer>
    </div>
  );
}
