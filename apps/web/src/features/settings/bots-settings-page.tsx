import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchWatchlistGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import type { Settings } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import {
  NumberField,
  SelectField,
  SettingsCard,
  SettingsPageShell,
  SettingsSaveBar,
} from './settings-form';
import { groupSelectOptions } from './tokens-settings-page';
import {
  useSettings,
  useTokenSettings,
  useUpdateSettings,
  useUpdateTokenSettings,
} from './use-settings';

export function BotsSettingsPage() {
  const settings = useSettings();

  if (settings.isPending) return <LoadingRows rows={8} />;
  if (settings.isError) {
    return (
      <ErrorState
        message={toRussianError(settings.error, 'Не удалось загрузить настройки роботов')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  return <BotsForm settings={settings.data} />;
}

function BotsForm({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const [values, setValues] = useState({
    botTickIntervalSeconds: String(settings.botTickIntervalSeconds),
    botQuoteMaxAgeSeconds: String(settings.botQuoteMaxAgeSeconds),
    botDefaultBudgetUsd: settings.botDefaultBudgetUsd,
    botDefaultMaxPositions: String(settings.botDefaultMaxPositions),
    botDefaultPositionSizePct: String(settings.botDefaultPositionSizePct),
    botDefaultFeeBps: String(settings.botDefaultFeeBps),
    botDefaultSlippageBps: String(settings.botDefaultSlippageBps),
    botDefaultDailyLossPct: String(settings.botDefaultDailyLossPct),
    botDefaultCooldownMinutes: String(settings.botDefaultCooldownMinutes),
  });

  const set = (key: keyof typeof values, value: string | boolean) =>
    setValues((current) => ({ ...current, [key]: value }));

  return (
    <SettingsPageShell
      title="Роботы"
      description="Параметры бумажной торговли и значения по умолчанию для новых ботов."
    >
      <SettingsCard title="Исполнение" description="Частота тиков и допустимый возраст котировки.">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Интервал тика"
            hint="15–3600 секунд. Влияет на скорость реакции стратегий."
            value={values.botTickIntervalSeconds}
            onChange={(value) => set('botTickIntervalSeconds', value)}
            min={15}
            max={3600}
            suffix="сек"
          />
          <NumberField
            label="Максимальный возраст котировки"
            hint="60–3600 секунд. Старше — бот пропускает сигнал."
            value={values.botQuoteMaxAgeSeconds}
            onChange={(value) => set('botQuoteMaxAgeSeconds', value)}
            min={60}
            max={3600}
            suffix="сек"
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Новый бот по умолчанию">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Бюджет"
            value={values.botDefaultBudgetUsd}
            onChange={(value) => set('botDefaultBudgetUsd', value)}
            min={100}
            suffix="USD"
          />
          <NumberField
            label="Максимум позиций"
            value={values.botDefaultMaxPositions}
            onChange={(value) => set('botDefaultMaxPositions', value)}
            min={1}
            max={20}
          />
          <NumberField
            label="Размер позиции"
            value={values.botDefaultPositionSizePct}
            onChange={(value) => set('botDefaultPositionSizePct', value)}
            min={1}
            max={100}
            suffix="%"
          />
          <NumberField
            label="Комиссия"
            value={values.botDefaultFeeBps}
            onChange={(value) => set('botDefaultFeeBps', value)}
            min={0}
            max={500}
            suffix="bps"
          />
          <NumberField
            label="Slippage"
            value={values.botDefaultSlippageBps}
            onChange={(value) => set('botDefaultSlippageBps', value)}
            min={0}
            max={500}
            suffix="bps"
          />
          <NumberField
            label="Дневной лимит убытка"
            value={values.botDefaultDailyLossPct}
            onChange={(value) => set('botDefaultDailyLossPct', value)}
            min={0}
            max={100}
            suffix="%"
          />
          <NumberField
            label="Пауза после сделки"
            value={values.botDefaultCooldownMinutes}
            onChange={(value) => set('botDefaultCooldownMinutes', value)}
            min={0}
            max={1440}
            suffix="мин"
          />
        </div>
      </SettingsCard>

      <RobotTokenGroupCard />

      <SettingsSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={
          update.isError ? toRussianError(update.error, 'Не удалось сохранить настройки') : null
        }
        onSave={() =>
          update.mutate({
            botTickIntervalSeconds: Number(values.botTickIntervalSeconds),
            botQuoteMaxAgeSeconds: Number(values.botQuoteMaxAgeSeconds),
            botDefaultBudgetUsd: values.botDefaultBudgetUsd,
            botDefaultMaxPositions: Number(values.botDefaultMaxPositions),
            botDefaultPositionSizePct: Number(values.botDefaultPositionSizePct),
            botDefaultFeeBps: Number(values.botDefaultFeeBps),
            botDefaultSlippageBps: Number(values.botDefaultSlippageBps),
            botDefaultDailyLossPct: Number(values.botDefaultDailyLossPct),
            botDefaultCooldownMinutes: Number(values.botDefaultCooldownMinutes),
          })
        }
      />
    </SettingsPageShell>
  );
}

/**
 * Robot token group selector, writing the same `token_settings.robotGroupId`
 * as the dedicated tokens settings page. Its query/error state is handled
 * locally so a failure here does not block the rest of the page.
 */
function RobotTokenGroupCard() {
  const tokenSettings = useTokenSettings();
  const watchlistGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });
  const update = useUpdateTokenSettings();
  const [draft, setDraft] = useState<string | null>(null);

  const groups = watchlistGroups.data?.groups ?? [];
  const options = groupSelectOptions(groups);
  const selected = draft ?? tokenSettings.data?.robotGroupId ?? '';

  const pending = tokenSettings.isPending || watchlistGroups.isPending;
  const loadError = tokenSettings.isError || watchlistGroups.isError;

  return (
    <SettingsCard
      title="Группа токенов для роботов"
      description="Из какой группы робот выбирает токены. Пустое значение означает «Избранное»."
    >
      {pending ? (
        <LoadingRows rows={2} />
      ) : loadError ? (
        <ErrorState
          message={toRussianError(
            tokenSettings.error ?? watchlistGroups.error,
            'Не удалось загрузить группу токенов',
          )}
          onRetry={() => {
            void tokenSettings.refetch();
            void watchlistGroups.refetch();
          }}
        />
      ) : (
        <div className="space-y-4">
          <SelectField
            label="Группа для роботов"
            hint="Список токенов в настройке бота и серверная проверка"
            value={selected}
            onChange={setDraft}
            options={options}
          />
          <SettingsSaveBar
            pending={update.isPending}
            saved={update.isSuccess}
            error={
              update.isError ? toRussianError(update.error, 'Не удалось сохранить настройки') : null
            }
            label="Сохранить группу токенов"
            onSave={() => update.mutate({ robotGroupId: selected || null })}
          />
          <div className="text-sm">
            <Link to="/settings/tokens" className="text-emerald-700 hover:text-emerald-800">
              Настроить группы токенов →
            </Link>
          </div>
        </div>
      )}
    </SettingsCard>
  );
}
