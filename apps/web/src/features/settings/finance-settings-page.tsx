import { ErrorState, LoadingRows } from '@/components/ui/states';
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
  FinanceFxRatesResponse,
} from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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
