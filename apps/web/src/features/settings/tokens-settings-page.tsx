import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchWatchlistGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import type { TokenSettings, WatchlistGroup } from '@nexter/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SelectField, SettingsCard, SettingsPageShell, SettingsSaveBar } from './settings-form';
import { useTokenSettings, useUpdateTokenSettings } from './use-settings';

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

export function TokensSettingsPage() {
  const tokenSettings = useTokenSettings();
  const watchlistGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });

  if (tokenSettings.isPending || watchlistGroups.isPending) return <LoadingRows rows={6} />;
  if (tokenSettings.isError || watchlistGroups.isError) {
    return (
      <ErrorState
        message={toRussianError(
          tokenSettings.error ?? watchlistGroups.error,
          'Не удалось загрузить настройки токенов',
        )}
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
  const update = useUpdateTokenSettings();
  const [values, setValues] = useState<TokensSettingsViewValues>({
    buyGroupId: settings.buyGroupId ?? '',
    robotGroupId: settings.robotGroupId ?? '',
  });

  return (
    <TokensSettingsView
      groups={groups}
      values={values}
      onBuyGroupChange={(value) => setValues((current) => ({ ...current, buyGroupId: value }))}
      onRobotGroupChange={(value) => setValues((current) => ({ ...current, robotGroupId: value }))}
      pending={update.isPending}
      saved={update.isSuccess}
      error={update.isError ? toRussianError(update.error, 'Не удалось сохранить настройки') : null}
      onSave={() =>
        update.mutate({
          buyGroupId: values.buyGroupId || null,
          robotGroupId: values.robotGroupId || null,
        })
      }
    />
  );
}
