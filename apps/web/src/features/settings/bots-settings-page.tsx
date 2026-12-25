import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchWatchlistGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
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
import { SetRow, SignalError, SignalLoading, SignalSaveBar } from './signal-settings-ui';

export function BotsSettingsPage() {
  const signal = useSignalDesign();
  const settings = useSettings();

  if (settings.isPending) {
    return signal ? (
      <>
        <h2>Роботы</h2>
        <SignalLoading label="Загружаю настройки роботов…" />
      </>
    ) : (
      <LoadingRows rows={8} />
    );
  }
  if (settings.isError) {
    const message = toRussianError(settings.error, 'Не удалось загрузить настройки роботов');
    return signal ? (
      <>
        <h2>Роботы</h2>
        <SignalError message={message} onRetry={() => void settings.refetch()} />
      </>
    ) : (
      <ErrorState message={message} onRetry={() => void settings.refetch()} />
    );
  }

  return <BotsForm settings={settings.data} />;
}

function BotsForm({ settings }: { settings: Settings }) {
  const signal = useSignalDesign();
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

  const save = () =>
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
    });
  const error = update.isError
    ? toRussianError(update.error, 'Не удалось сохранить настройки')
    : null;

  if (signal) {
    const rows: Array<{
      key: keyof typeof values;
      title: string;
      desc: string;
      suffix: string;
      width?: number;
    }> = [
      {
        key: 'botTickIntervalSeconds',
        title: 'Интервал тика',
        desc: '15–3600 секунд. Влияет на скорость реакции стратегий.',
        suffix: 'сек',
      },
      {
        key: 'botQuoteMaxAgeSeconds',
        title: 'Максимальный возраст котировки',
        desc: '60–3600 секунд. Старше — бот пропускает сигнал.',
        suffix: 'сек',
      },
      {
        key: 'botDefaultBudgetUsd',
        title: 'Бюджет нового бота',
        desc: 'Значение по умолчанию для нового робота, минимум 100 USD',
        suffix: 'USD',
        width: 130,
      },
      {
        key: 'botDefaultMaxPositions',
        title: 'Максимум позиций',
        desc: '1–20 одновременно открытых позиций',
        suffix: 'поз.',
        width: 110,
      },
      {
        key: 'botDefaultPositionSizePct',
        title: 'Размер позиции',
        desc: '1–100% бюджета на одну позицию',
        suffix: '%',
        width: 110,
      },
      {
        key: 'botDefaultFeeBps',
        title: 'Комиссия',
        desc: '0–500 bps',
        suffix: 'bps',
        width: 110,
      },
      {
        key: 'botDefaultSlippageBps',
        title: 'Slippage',
        desc: '0–500 bps',
        suffix: 'bps',
        width: 110,
      },
      {
        key: 'botDefaultDailyLossPct',
        title: 'Дневной лимит убытка',
        desc: '0–100% бюджета',
        suffix: '%',
        width: 110,
      },
      {
        key: 'botDefaultCooldownMinutes',
        title: 'Пауза после сделки',
        desc: '0–1440 минут',
        suffix: 'мин',
        width: 110,
      },
    ];
    return (
      <>
        <h2>Роботы</h2>
        {rows.map((row, index) => (
          <SetRow key={row.key} noBorder={index === 0} title={row.title} desc={row.desc}>
            <input
              className="fa-input"
              style={{ width: row.width ?? 110 }}
              inputMode="decimal"
              aria-label={row.title}
              value={String(values[row.key])}
              onChange={(event) => set(row.key, event.target.value)}
            />
            <span className="fa-small fa-muted">{row.suffix}</span>
          </SetRow>
        ))}
        <SignalRobotTokenGroupCard />
        <SignalSaveBar
          pending={update.isPending}
          saved={update.isSuccess}
          error={error}
          onSave={save}
        />
      </>
    );
  }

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
        error={error}
        onSave={save}
      />
    </SettingsPageShell>
  );
}

function SignalRobotTokenGroupCard() {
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
    <div
      className="fa-card tight"
      style={{ marginTop: 12, marginBottom: 12, background: 'var(--surface-soft)' }}
    >
      <h3 style={{ margin: '0 0 3px', fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>
        Группа токенов для роботов
      </h3>
      <div className="fa-small fa-muted" style={{ marginBottom: 10 }}>
        Из какой группы робот выбирает токены. Пустое значение означает «Избранное».
      </div>
      {pending ? (
        <SignalLoading label="Загружаю группу токенов…" />
      ) : loadError ? (
        <SignalError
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
        <>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <label className="fa-field" style={{ flex: '1 1 240px' }}>
              <span>Группа для роботов</span>
              <select
                className="fa-select"
                aria-label="Группа для роботов"
                value={selected}
                onChange={(event) => setDraft(event.target.value)}
              >
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="fa-btn primary sm"
              onClick={() => update.mutate({ robotGroupId: selected || null })}
              disabled={update.isPending}
            >
              {update.isPending ? 'Сохраняю…' : 'Сохранить группу токенов'}
            </button>
            {update.isError ? (
              <span className="fa-small" role="alert" style={{ color: 'var(--danger)' }}>
                {toRussianError(update.error, 'Не удалось сохранить настройки')}
              </span>
            ) : null}
            {update.isSuccess ? <span className="fa-small fa-muted">Сохранено</span> : null}
          </div>
          <Link to="/settings/tokens" className="fa-small" style={{ color: 'var(--cobalt)' }}>
            Настроить группы токенов →
          </Link>
        </>
      )}
    </div>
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
