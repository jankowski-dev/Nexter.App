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
import { useSignalDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import type {
  FinanceAccountWithBalance,
  FinanceFxCurrency,
  FinanceFxRate,
  FinanceFxRatesResponse,
} from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { SettingsCard, SettingsPageShell, SettingsSaveBar } from './settings-form';
import {
  financeDashboardAccountKindLabels,
  toggleDashboardAccountId,
} from './finance-dashboard-accounts';
import {
  SetRow,
  SignalError,
  SignalIcon,
  SignalLoading,
  SignalNote,
  SignalSaveBar,
  SignalSwitch,
} from './signal-settings-ui';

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
  const signal = useSignalDesign();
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

  if (signal) {
    return (
      <SignalFinanceView
        rates={rates.data}
        refreshPending={refresh.isPending}
        refreshError={
          refresh.isError ? toRussianError(refresh.error, 'Не удалось получить курсы НБРБ') : null
        }
        onRefresh={() => refresh.mutate()}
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

function SignalFinanceView({
  rates,
  refreshPending,
  refreshError,
  onRefresh,
}: {
  rates: FinanceFxRatesResponse;
  refreshPending: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}) {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: fetchFinanceAccounts });
  const selection = useQuery({
    queryKey: ['finance-dashboard-accounts'],
    queryFn: fetchFinanceDashboardAccounts,
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [dashboardDraft, setDashboardDraft] = useState<string[] | null>(null);

  useEffect(() => {
    setDrafts((current) => {
      const next: Record<string, string> = {};
      for (const rate of rates.rates) {
        next[rate.currency] = current[rate.currency] ?? rate.rate;
      }
      return next;
    });
  }, [rates.rates]);

  const saveRates = useMutation({
    mutationFn: async (changes: Array<{ currency: FinanceFxCurrency; rate: string }>) => {
      for (const change of changes) {
        const data = await updateFinanceFxRate(change.currency, { rate: change.rate.trim() });
        queryClient.setQueryData(['finance-fx-rates'], data);
      }
    },
    onSuccess: () => {
      setDrafts({});
      void queryClient.invalidateQueries({ queryKey: ['finance-fx-rates'] });
    },
  });

  const resetRate = useMutation({
    mutationFn: (currency: FinanceFxCurrency) => resetFinanceFxRate(currency),
    onSuccess: (data, currency) => {
      queryClient.setQueryData(['finance-fx-rates'], data);
      const updated = data.rates.find((rate) => rate.currency === currency);
      if (updated) {
        setDrafts((current) => ({ ...current, [currency]: updated.rate }));
      }
    },
  });

  const capitalUpdate = useMutation({
    mutationFn: ({ id, includeInCapital }: { id: string; includeInCapital: boolean }) =>
      updateFinanceAccount(id, { includeInCapital }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['finance-accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  const saveDashboard = useMutation({
    mutationFn: (accountIds: string[]) => updateFinanceDashboardAccounts({ accountIds }),
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-dashboard-accounts'], data);
      void queryClient.invalidateQueries({ queryKey: ['finance-dashboard-accounts'] });
      setDashboardDraft(null);
    },
  });

  const activeAccounts = (accounts.data?.accounts ?? []).filter((account) => !account.archivedAt);
  const selected = dashboardDraft ?? selection.data?.accountIds ?? [];
  const includedCount = activeAccounts.filter((account) => account.includeInCapital).length;
  const hasRateDraft =
    rates.rates.length > 0 &&
    rates.rates.some((rate) => (drafts[rate.currency] ?? rate.rate).trim() !== rate.rate);

  return (
    <>
      <h2>Финансы и курсы</h2>

      <SetRow
        noBorder
        title="Учитывать счета в капитале"
        desc="Активы минус обязательства формируют чистый капитал"
      >
        {activeAccounts.length > 0 ? (
          <span className="fa-small fa-muted">
            Учитываются: {includedCount} из {activeAccounts.length}
          </span>
        ) : null}
      </SetRow>
      {accounts.isPending ? <SignalLoading label="Загружаю счета…" /> : null}
      {accounts.isError ? (
        <SignalError
          message={toRussianError(accounts.error, 'Не удалось загрузить счета для капитала')}
          onRetry={() => void accounts.refetch()}
        />
      ) : null}
      {capitalUpdate.isError ? (
        <div className="fa-inline-note warn" role="alert" style={{ marginBottom: 10 }}>
          <SignalIcon name="info" size={14} />
          <span>
            {toRussianError(capitalUpdate.error, 'Не удалось сохранить настройку капитала')}
          </span>
        </div>
      ) : null}
      {accounts.data ? (
        activeAccounts.length === 0 ? (
          <div className="fa-empty" style={{ marginBottom: 12 }}>
            <b>Счетов нет</b>
            Добавьте финансовый счёт, чтобы выбрать его для расчёта капитала.
          </div>
        ) : (
          <div className="fa-list" style={{ marginBottom: 12 }}>
            {activeAccounts.map((account: FinanceAccountWithBalance) => (
              <div className="fa-list-row" style={{ padding: '9px 12px' }} key={account.id}>
                <span className={`fa-ic-square ${Number(account.balance) < 0 ? 'rose' : 'mint'}`}>
                  <SignalIcon
                    name={
                      account.kind === 'credit'
                        ? 'credit-card'
                        : account.currency !== 'BYN'
                          ? 'globe'
                          : 'card'
                    }
                    size={14}
                  />
                </span>
                <span className="fa-list-main">
                  <b>{account.name}</b>
                  <small>
                    {financeDashboardAccountKindLabels[account.kind]} · {account.currency} ·{' '}
                    {account.balance} {account.currency}
                  </small>
                </span>
                <SignalSwitch
                  checked={account.includeInCapital}
                  disabled={capitalUpdate.isPending}
                  label={`Учитывать счёт ${account.name} в капитале`}
                  onChange={(checked) => {
                    if (checked === account.includeInCapital) return;
                    capitalUpdate.mutate({ id: account.id, includeInCapital: checked });
                  }}
                />
              </div>
            ))}
          </div>
        )
      ) : null}

      <SetRow title="Курсы НБРБ" desc="Используются для пересчёта валютных счетов и капитала">
        <span className="fa-small fa-muted">
          {rates.stale ? 'Требуется обновление' : 'Курсы актуальны'}
        </span>
        <button type="button" className="fa-btn sm" onClick={onRefresh} disabled={refreshPending}>
          {refreshPending ? 'Обновляю…' : 'Обновить из НБРБ'}
        </button>
      </SetRow>
      {refreshError ? (
        <div className="fa-inline-note warn" role="alert" style={{ marginBottom: 10 }}>
          <SignalIcon name="info" size={14} />
          <span>{refreshError}</span>
        </div>
      ) : null}

      {rates.rates.length === 0 ? (
        <div className="fa-empty" style={{ marginBottom: 12 }}>
          <b>Курсов пока нет</b>
          Нажмите «Обновить из НБРБ», чтобы загрузить USD, EUR и CNY.
        </div>
      ) : (
        <div
          className="fa-card tight"
          style={{ marginBottom: 12, background: 'var(--surface-soft)' }}
        >
          <div className="fa-form-grid">
            {rates.rates.map((rate) => (
              <label className="fa-field" key={rate.currency}>
                <span>
                  {rate.currency} → BYN{' '}
                  <span className="fa-small fa-muted">· {updatedLabel(rate)}</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    className="fa-input"
                    aria-label={`Курс ${rate.currency} к BYN`}
                    inputMode="decimal"
                    autoComplete="off"
                    value={drafts[rate.currency] ?? rate.rate}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [rate.currency]: event.target.value,
                      }))
                    }
                  />
                  <span
                    className={`fa-badge ${rate.source === 'manual' ? 'warn' : 'pos'}`}
                    style={{ flex: 'none' }}
                  >
                    {rate.source === 'manual' ? 'вручную' : 'НБРБ'}
                  </span>
                  {rate.source === 'manual' ? (
                    <button
                      type="button"
                      className="fa-btn sm"
                      onClick={() => resetRate.mutate(rate.currency)}
                      disabled={resetRate.isPending}
                      title="Вернуть курс НБРБ"
                    >
                      НБРБ
                    </button>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
          {saveRates.isError ? (
            <div className="fa-inline-note warn" role="alert" style={{ marginTop: 9 }}>
              <SignalIcon name="info" size={14} />
              <span>{toRussianError(saveRates.error, 'Не удалось сохранить курс')}</span>
            </div>
          ) : null}
          {resetRate.isError ? (
            <div className="fa-inline-note warn" role="alert" style={{ marginTop: 9 }}>
              <SignalIcon name="info" size={14} />
              <span>{toRussianError(resetRate.error, 'Не удалось вернуть курс НБРБ')}</span>
            </div>
          ) : null}
          <div className="fa-main-action-bar" style={{ marginTop: 9 }}>
            <button
              type="button"
              className="fa-btn primary sm"
              disabled={saveRates.isPending}
              onClick={() => {
                const changes = rates.rates
                  .map((rate) => ({
                    currency: rate.currency,
                    rate: (drafts[rate.currency] ?? rate.rate).trim(),
                  }))
                  .filter(
                    (change) =>
                      change.rate !== rates.rates.find((r) => r.currency === change.currency)?.rate,
                  );
                if (changes.length === 0) return;
                saveRates.mutate(changes);
              }}
            >
              {saveRates.isPending ? 'Сохраняю…' : 'Сохранить курсы'}
            </button>
            <span className="fa-small fa-muted">
              Текущие: {rates.rates.map((rate) => `${rate.currency} ${rate.rate}`).join(' · ')}
            </span>
            {saveRates.isSuccess && !hasRateDraft ? (
              <span className="fa-small fa-muted">Сохранено</span>
            ) : null}
          </div>
        </div>
      )}

      <SetRow
        title="Счета на дашборде"
        desc="Какие счета показывать в блоке «Финансы» на Dashboard"
      >
        {selection.data ? (
          <span className="fa-small fa-muted">
            Выбрано {selected.length} из {activeAccounts.length}
          </span>
        ) : null}
      </SetRow>
      {accounts.isPending || selection.isPending ? (
        <SignalLoading label="Загружаю счета дашборда…" />
      ) : null}
      {accounts.isError || selection.isError ? (
        <SignalError
          message={toRussianError(
            accounts.error ?? selection.error,
            'Не удалось загрузить счета для дашборда',
          )}
          onRetry={() => {
            void accounts.refetch();
            void selection.refetch();
          }}
        />
      ) : null}
      {accounts.data && selection.data ? (
        activeAccounts.length === 0 ? (
          <div className="fa-empty">
            <b>Счетов нет</b>
            Добавьте финансовый счёт, чтобы выбрать его для дашборда.
          </div>
        ) : (
          <>
            <div className="fa-pill-row" style={{ marginBottom: 8 }}>
              {activeAccounts.map((account: FinanceAccountWithBalance) => {
                const on = selected.includes(account.id);
                return (
                  <button
                    type="button"
                    key={account.id}
                    className={`fa-pill${on ? ' active' : ''}`}
                    aria-pressed={on}
                    onClick={() =>
                      setDashboardDraft((current) =>
                        toggleDashboardAccountId(
                          current ?? selection.data?.accountIds ?? [],
                          account.id,
                        ),
                      )
                    }
                  >
                    {on ? <SignalIcon name="check" size={12} /> : null}
                    {account.name}
                  </button>
                );
              })}
            </div>
            <SignalSaveBar
              pending={saveDashboard.isPending}
              saved={saveDashboard.isSuccess}
              error={
                saveDashboard.isError
                  ? toRussianError(saveDashboard.error, 'Не удалось сохранить счета')
                  : null
              }
              onSave={() => saveDashboard.mutate(selected)}
            />
          </>
        )
      ) : null}

      <div style={{ marginTop: 12 }}>
        <SignalNote>
          Активы минус обязательства формируют чистый капитал. Остальные счета остаются в операциях,
          журнале и статистике. Курсы и состав счетов сохраняются на сервере с аудитом.
        </SignalNote>
      </div>
    </>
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
