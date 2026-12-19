import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import {
  fetchFinanceAccounts,
  fetchFinanceDashboardAccounts,
  fetchFinanceFxRates,
  refreshFinanceFxRates,
  resetFinanceFxRate,
  updateFinanceAccount,
  updateFinanceDashboardAccounts,
  updateFinanceFxRate,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import type {
  FinanceAccountWithBalance,
  FinanceFxCurrency,
  FinanceFxRate,
} from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { SettingsCard, SettingsPageShell, SettingsSaveBar } from './settings-form';
import {
  financeDashboardAccountKindLabels,
  toggleDashboardAccountId,
} from './finance-dashboard-accounts';

const currencyLabels: Record<FinanceFxCurrency, string> = {
  USD: 'Доллар США',
  EUR: 'Евро',
  CNY: 'Китайский юань',
};

const currencySymbols: Record<FinanceFxCurrency, string> = {
  USD: 'USD',
  EUR: 'EUR',
  CNY: 'CNY',
};

function updatedLabel(rate: FinanceFxRate): string {
  const date = new Date(rate.fetchedAt);
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function RateRow({
  rate,
  pending,
  onSave,
  onReset,
}: {
  rate: FinanceFxRate;
  pending: boolean;
  onSave: (value: string) => void;
  onReset: () => void;
}) {
  const [value, setValue] = useState(rate.rate);

  useEffect(() => {
    setValue(rate.rate);
  }, [rate.rate]);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-3">
      <div className="min-w-[180px] flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-zinc-900">
            {currencyLabels[rate.currency]}
          </span>
          <Badge tone={rate.source === 'manual' ? 'warning' : 'success'}>
            {rate.source === 'manual' ? 'вручную' : 'НБРБ'}
          </Badge>
        </div>
        <div className="mt-0.5 text-[11px] text-zinc-500">
          {currencySymbols[rate.currency]} · {updatedLabel(rate)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-zinc-500">1 {rate.currency} =</span>
        <Input
          aria-label={`Курс ${rate.currency} к BYN`}
          className="h-9 w-32 font-mono tabular-nums"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <span className="text-xs text-zinc-500">BYN</span>
        <Button className="h-9 px-3 text-xs" onClick={() => onSave(value)} disabled={pending}>
          Сохранить
        </Button>
        {rate.source === 'manual' ? (
          <Button variant="ghost" className="h-9 px-3 text-xs" onClick={onReset} disabled={pending}>
            Вернуть НБРБ
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function FinanceSettingsPage() {
  const queryClient = useQueryClient();
  const rates = useQuery({ queryKey: ['finance-fx-rates'], queryFn: fetchFinanceFxRates });
  const autoRefreshTried = useRef(false);

  const refresh = useMutation({
    mutationFn: refreshFinanceFxRates,
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-fx-rates'], data);
    },
  });
  const update = useMutation({
    mutationFn: ({ currency, rate }: { currency: FinanceFxCurrency; rate: string }) =>
      updateFinanceFxRate(currency, { rate }),
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-fx-rates'], data);
    },
  });
  const reset = useMutation({
    mutationFn: (currency: FinanceFxCurrency) => resetFinanceFxRate(currency),
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-fx-rates'], data);
    },
  });

  useEffect(() => {
    if (autoRefreshTried.current || rates.isPending || rates.isError) return;
    if (!rates.data?.stale) return;
    autoRefreshTried.current = true;
    refresh.mutate();
  }, [rates.data?.stale, rates.isError, rates.isPending, refresh]);

  if (rates.isPending) return <LoadingRows rows={4} />;
  if (rates.isError) {
    return (
      <ErrorState
        message={toRussianError(rates.error, 'Не удалось загрузить курсы валют')}
        onRetry={() => void rates.refetch()}
      />
    );
  }

  return (
    <SettingsPageShell
      title="Курсы валют"
      description="Курсы НБРБ для новых счетов и долларового эквивалента в финансах."
    >
      <SettingsCard
        title="Курсы к белорусскому рублю"
        description="Курсы обновляются из НБРБ при открытии страницы, если им больше 12 часов. Ручной курс не перезаписывается."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-zinc-500">
            {rates.data?.stale ? 'Требуется обновление' : 'Курсы актуальны'}
          </span>
          <Button variant="secondary" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            {refresh.isPending ? 'Обновляю…' : 'Обновить из НБРБ'}
          </Button>
        </div>
        {refresh.isError ? (
          <p className="text-sm text-red-700">
            {toRussianError(refresh.error, 'Не удалось получить курсы НБРБ')}
          </p>
        ) : null}
        {update.isError ? (
          <p className="text-sm text-red-700">
            {toRussianError(update.error, 'Не удалось сохранить курс')}
          </p>
        ) : null}
        {reset.isError ? (
          <p className="text-sm text-red-700">
            {toRussianError(reset.error, 'Не удалось вернуть курс НБРБ')}
          </p>
        ) : null}

        {rates.data?.rates.length ? (
          <div className="space-y-2">
            {rates.data.rates.map((rate) => (
              <RateRow
                key={rate.currency}
                rate={rate}
                pending={update.isPending || reset.isPending}
                onSave={(value) => update.mutate({ currency: rate.currency, rate: value.trim() })}
                onReset={() => reset.mutate(rate.currency)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 px-4 py-8 text-center">
            <p className="text-sm font-medium text-zinc-700">Курсов пока нет</p>
            <p className="mt-1 text-xs text-zinc-500">
              Нажмите «Обновить из НБРБ», чтобы загрузить USD, EUR и CNY.
            </p>
          </div>
        )}
      </SettingsCard>
      <DashboardAccountsCard />
      <CapitalAccountsCard />
    </SettingsPageShell>
  );
}

function DashboardAccountsCard() {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: fetchFinanceAccounts });
  const selection = useQuery({
    queryKey: ['finance-dashboard-accounts'],
    queryFn: fetchFinanceDashboardAccounts,
  });
  const [draft, setDraft] = useState<string[] | null>(null);
  const save = useMutation({
    mutationFn: (accountIds: string[]) => updateFinanceDashboardAccounts({ accountIds }),
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-dashboard-accounts'], data);
      void queryClient.invalidateQueries({ queryKey: ['finance-dashboard-accounts'] });
      setDraft(null);
    },
  });
  const selected = draft ?? selection.data?.accountIds ?? [];
  const activeAccounts = (accounts.data?.accounts ?? []).filter((account) => !account.archivedAt);

  return (
    <SettingsCard
      title="Дашборд"
      description="Выберите счета, которые учитываются в блоке «Финансы» на дашборде."
    >
      {accounts.isPending || selection.isPending ? (
        <LoadingRows rows={3} />
      ) : accounts.isError || selection.isError ? (
        <ErrorState
          message={toRussianError(
            accounts.error ?? selection.error,
            'Не удалось загрузить счета для дашборда',
          )}
          onRetry={() => {
            void accounts.refetch();
            void selection.refetch();
          }}
        />
      ) : activeAccounts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
          Добавьте финансовый счёт, чтобы выбрать его для дашборда.
        </p>
      ) : (
        <div className="space-y-2">
          {activeAccounts.map((account: FinanceAccountWithBalance) => {
            const checked = selected.includes(account.id);
            return (
              <label
                key={account.id}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2.5"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-emerald-600"
                    checked={checked}
                    onChange={() =>
                      setDraft((current) =>
                        toggleDashboardAccountId(
                          current ?? selection.data?.accountIds ?? [],
                          account.id,
                        ),
                      )
                    }
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-900">
                      {account.name}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {financeDashboardAccountKindLabels[account.kind]} · {account.currency}
                    </span>
                  </span>
                </span>
                <span className="font-mono text-sm tabular-nums text-zinc-700">
                  {account.balance} {account.currency}
                </span>
              </label>
            );
          })}
          <SettingsSaveBar
            pending={save.isPending}
            saved={save.isSuccess}
            error={save.isError ? toRussianError(save.error, 'Не удалось сохранить счета') : null}
            onSave={() => save.mutate(selected)}
          />
        </div>
      )}
    </SettingsCard>
  );
}

function CapitalAccountsCard() {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: fetchFinanceAccounts });
  const update = useMutation({
    mutationFn: ({ id, includeInCapital }: { id: string; includeInCapital: boolean }) =>
      updateFinanceAccount(id, { includeInCapital }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['finance-accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });
  const activeAccounts = (accounts.data?.accounts ?? []).filter((account) => !account.archivedAt);
  const includedCount = activeAccounts.filter((account) => account.includeInCapital).length;

  return (
    <SettingsCard
      title="Капитал"
      description="Выберите счета, которые формируют активы, обязательства и чистый капитал. Остальные счета остаются в операциях, журнале и статистике."
    >
      {accounts.isPending ? (
        <LoadingRows rows={3} />
      ) : accounts.isError ? (
        <ErrorState
          message={toRussianError(accounts.error, 'Не удалось загрузить счета для капитала')}
          onRetry={() => void accounts.refetch()}
        />
      ) : activeAccounts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
          Добавьте финансовый счёт, чтобы выбрать его для расчёта капитала.
        </p>
      ) : (
        <div className="space-y-2">
          <p className="px-1 text-xs text-zinc-500">
            Учитываются в капитале: {includedCount} из {activeAccounts.length}
          </p>
          {activeAccounts.map((account: FinanceAccountWithBalance) => {
            const pending = update.isPending && update.variables?.id === account.id;
            return (
              <div
                key={account.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2.5"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Switch
                    checked={account.includeInCapital}
                    disabled={update.isPending}
                    label={`Учитывать счёт ${account.name} в капитале`}
                    onChange={(checked) => {
                      if (checked === account.includeInCapital) return;
                      update.mutate({ id: account.id, includeInCapital: checked });
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-900">
                      {account.name}
                      {pending ? (
                        <span className="ml-2 text-[11px] font-normal text-zinc-400">
                          сохраняю…
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {financeDashboardAccountKindLabels[account.kind]} · {account.currency}
                    </span>
                  </span>
                </span>
                <span className="font-mono text-sm tabular-nums text-zinc-700">
                  {account.balance} {account.currency}
                </span>
              </div>
            );
          })}
          {update.isError ? (
            <p role="alert" className="text-xs text-rose-600">
              {toRussianError(update.error, 'Не удалось сохранить настройку капитала')}
            </p>
          ) : null}
        </div>
      )}
    </SettingsCard>
  );
}
