import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchWatchlistGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import type { TokenSettings, WatchlistGroup } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SelectField, SettingsCard, SettingsPageShell, SettingsSaveBar } from './settings-form';
import { useTokenSettings, useUpdateTokenSettings } from './use-settings';
import { SetRow, SignalError, SignalLoading, SignalSaveBar } from './signal-settings-ui';

export const DEFAULT_GROUP_OPTION = 'По умолчанию (Избранное)';

/** Build the select options: a default option first, then every group. */
export function groupSelectOptions(
  groups: WatchlistGroup[],
): Array<{ value: string; label: string }> {
  return [
    { value: '', label: DEFAULT_GROUP_OPTION },
    ...groups.map((group) => ({ value: group.id, label: group.name })),
  ];
}

export interface TokensSettingsViewValues {
  buyGroupId: string;
  robotGroupId: string;
}

/**
 * Pure, presentational settings view. Kept free of data-fetching hooks so the
 * test can render it with `renderToStaticMarkup` without a QueryClient.
 */
export function TokensSettingsView({
  groups,
  values,
  onBuyGroupChange,
  onRobotGroupChange,
  pending,
  saved,
  error,
  onSave,
}: {
  groups: WatchlistGroup[];
  values: TokensSettingsViewValues;
  onBuyGroupChange: (value: string) => void;
  onRobotGroupChange: (value: string) => void;
  pending: boolean;
  saved: boolean;
  error: string | null;
  onSave: () => void;
}) {
  const options = groupSelectOptions(groups);

  return (
    <SettingsPageShell
      title="Токены"
      description="Группы токенов для покупки и для бумажных роботов. Пустое значение означает «Избранное»."
    >
      <SettingsCard
        title="Группы токенов"
        description="Какая группа доступна для покупки и из какой группы робот выбирает токены."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Группа для покупки"
            hint="Кнопка «Купить» и серверная проверка покупки"
            value={values.buyGroupId}
            onChange={onBuyGroupChange}
            options={options}
          />
          <SelectField
            label="Группа для роботов"
            hint="Список токенов в настройке бота и серверная проверка"
            value={values.robotGroupId}
            onChange={onRobotGroupChange}
            options={options}
          />
        </div>
      </SettingsCard>

      <SettingsSaveBar pending={pending} saved={saved} error={error} onSave={onSave} />
    </SettingsPageShell>
  );
}

function SignalTokensSettingsView({
  groups,
  values,
  onBuyGroupChange,
  onRobotGroupChange,
  pending,
  saved,
  error,
  onSave,
}: {
  groups: WatchlistGroup[];
  values: TokensSettingsViewValues;
  onBuyGroupChange: (value: string) => void;
  onRobotGroupChange: (value: string) => void;
  pending: boolean;
  saved: boolean;
  error: string | null;
  onSave: () => void;
}) {
  const options = groupSelectOptions(groups);
  return (
    <>
      <h2>Токены</h2>
      <SetRow
        noBorder
        title="Группа для покупки"
        desc="Кнопка «Купить» и серверная проверка покупки. Пустое значение — «Избранное»."
      >
        <select
          className="fa-select"
          aria-label="Группа для покупки"
          value={values.buyGroupId}
          onChange={(event) => onBuyGroupChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </SetRow>
      <SetRow
        title="Группа для роботов"
        desc="Список токенов в настройке бота и серверная проверка"
      >
        <select
          className="fa-select"
          aria-label="Группа для роботов"
          value={values.robotGroupId}
          onChange={(event) => onRobotGroupChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </SetRow>
      <SignalSaveBar pending={pending} saved={saved} error={error} onSave={onSave} />
    </>
  );
}

export function TokensSettingsPage() {
  const signal = useSignalDesign();
  const tokenSettings = useTokenSettings();
  const watchlistGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });

  if (tokenSettings.isPending || watchlistGroups.isPending) {
    return signal ? (
      <>
        <h2>Токены</h2>
        <SignalLoading label="Загружаю настройки токенов…" />
      </>
    ) : (
      <LoadingRows rows={6} />
    );
  }
  if (tokenSettings.isError || watchlistGroups.isError) {
    const message = toRussianError(
      tokenSettings.error ?? watchlistGroups.error,
      'Не удалось загрузить настройки токенов',
    );
    if (signal) {
      return (
        <>
          <h2>Токены</h2>
          <SignalError
            message={message}
            onRetry={() => {
              void tokenSettings.refetch();
              void watchlistGroups.refetch();
            }}
          />
        </>
      );
    }
    return (
      <ErrorState
        message={message}
        onRetry={() => {
          void tokenSettings.refetch();
          void watchlistGroups.refetch();
        }}
      />
    );
  }

  return (
    <TokensSettingsForm groups={watchlistGroups.data?.groups ?? []} settings={tokenSettings.data} />
  );
}

function TokensSettingsForm({
  groups,
  settings,
}: {
  groups: WatchlistGroup[];
  settings: TokenSettings;
}) {
  const signal = useSignalDesign();
  const update = useUpdateTokenSettings();
  const [values, setValues] = useState<TokensSettingsViewValues>({
    buyGroupId: settings.buyGroupId ?? '',
    robotGroupId: settings.robotGroupId ?? '',
  });

  const viewProps = {
    groups,
    values,
    onBuyGroupChange: (value: string) =>
      setValues((current) => ({ ...current, buyGroupId: value })),
    onRobotGroupChange: (value: string) =>
      setValues((current) => ({ ...current, robotGroupId: value })),
    pending: update.isPending,
    saved: update.isSuccess,
    error: update.isError ? toRussianError(update.error, 'Не удалось сохранить настройки') : null,
    onSave: () =>
      update.mutate({
        buyGroupId: values.buyGroupId || null,
        robotGroupId: values.robotGroupId || null,
      }),
  };

  return signal ? (
    <SignalTokensSettingsView {...viewProps} />
  ) : (
    <TokensSettingsView {...viewProps} />
  );
}
