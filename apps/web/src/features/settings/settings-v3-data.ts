import {
  apiDelete,
  apiFetch,
  apiPost,
  downloadExport,
  fetchAiSettings,
  fetchFinanceAccounts,
  fetchFinanceDashboardAccounts,
  fetchFinanceFxRates,
  fetchWatchlistGroups,
  refreshFinanceFxRates,
  sendViberTest,
  testAiConnection,
  updateAiSettings,
  updateFinanceAccount,
  updateFinanceDashboardAccounts,
  updateFinanceFxRate,
} from '@/lib/api';
import {
  recoveryCodesResponseSchema,
  sessionsResponseSchema,
  type AiSettings,
  type AiTestResponse,
  type FinanceFxCurrency,
  type RecoveryCodesResponse,
  type SessionsResponse,
  type UpdateAiSettingsRequest,
  type ViberTestResponse,
} from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

export interface SettingsV3FinanceSaveRequest {
  rates: Array<{ currency: FinanceFxCurrency; rate: string }>;
  capital: Array<{ id: string; includeInCapital: boolean }>;
  dashboardAccountIds: string[] | null;
}

export type SettingsV3ExportDataset = 'transactions' | 'positions' | 'trade-groups';
export type SettingsV3ExportFormat = 'csv' | 'json';

export function useSettingsV3WatchlistGroups() {
  return useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });
}

export function useSettingsV3Ai() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['ai-settings'], queryFn: fetchAiSettings });
  const save = useMutation<AiSettings, Error, UpdateAiSettingsRequest>({
    mutationFn: updateAiSettings,
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-settings'], data);
    },
  });
  const test = useMutation<AiTestResponse, Error, void>({
    mutationFn: testAiConnection,
  });
  const clearKey = useMutation<AiSettings, Error, void>({
    mutationFn: () => updateAiSettings({ clearApiKey: true }),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-settings'], data);
    },
  });
  return { settings, save, test, clearKey };
}

export function useSettingsV3Finance() {
  const queryClient = useQueryClient();
  const rates = useQuery({ queryKey: ['finance-fx-rates'], queryFn: fetchFinanceFxRates });
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: fetchFinanceAccounts });
  const dashboard = useQuery({
    queryKey: ['finance-dashboard-accounts'],
    queryFn: fetchFinanceDashboardAccounts,
  });

  const autoRefreshTried = useRef(false);
  const refresh = useMutation({
    mutationFn: refreshFinanceFxRates,
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-fx-rates'], data);
    },
  });
  const stale = rates.data?.stale === true;
  useEffect(() => {
    if (autoRefreshTried.current || !stale) return;
    autoRefreshTried.current = true;
    refresh.mutate();
  }, [stale, refresh]);

  const save = useMutation<void, Error, SettingsV3FinanceSaveRequest>({
    mutationFn: async (request) => {
      for (const rate of request.rates) {
        const data = await updateFinanceFxRate(rate.currency, { rate: rate.rate });
        queryClient.setQueryData(['finance-fx-rates'], data);
      }
      for (const account of request.capital) {
        await updateFinanceAccount(account.id, { includeInCapital: account.includeInCapital });
      }
      if (request.dashboardAccountIds) {
        const data = await updateFinanceDashboardAccounts({
          accountIds: request.dashboardAccountIds,
        });
        queryClient.setQueryData(['finance-dashboard-accounts'], data);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['finance-fx-rates'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-dashboard-accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  return { rates, accounts, dashboard, save };
}

export function useSettingsV3ViberTest() {
  return useMutation<ViberTestResponse, Error, void>({
    mutationFn: sendViberTest,
  });
}

export function useSettingsV3Export() {
  return useMutation<
    void,
    Error,
    { dataset: SettingsV3ExportDataset; format: SettingsV3ExportFormat }
  >({
    mutationFn: ({ dataset, format }) => downloadExport(dataset, format, {}),
  });
}

export function useSettingsV3Sessions() {
  const queryClient = useQueryClient();
  const sessions = useQuery<SessionsResponse>({
    queryKey: ['sessions'],
    queryFn: () => apiFetch('/api/v1/auth/sessions', {}, sessionsResponseSchema),
  });
  const changePassword = useMutation<
    unknown,
    Error,
    { currentPassword: string; newPassword: string }
  >({
    mutationFn: (vars) => apiPost<unknown>('/api/v1/auth/password', vars),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
  const regenerateRecoveryCodes = useMutation<RecoveryCodesResponse, Error, { password: string }>({
    mutationFn: (vars) =>
      apiPost(
        '/api/v1/auth/recovery-codes',
        { password: vars.password },
        recoveryCodesResponseSchema,
      ),
  });
  const revokeSession = useMutation<unknown, Error, string>({
    mutationFn: (id) => apiDelete<unknown>(`/api/v1/auth/sessions/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
  return { sessions, changePassword, regenerateRecoveryCodes, revokeSession };
}
