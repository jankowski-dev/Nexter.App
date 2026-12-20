import {
  archiveSandboxPreset,
  archiveSandboxReplay,
  cancelSandboxReplay,
  createSandboxPreset,
  createSandboxReplay,
  createSandboxToken,
  fetchSandboxCoverage,
  fetchSandboxPresets,
  fetchSandboxReplay,
  fetchSandboxReplayChart,
  fetchSandboxReplayDecisions,
  fetchSandboxReplayReport,
  fetchSandboxReplays,
  fetchSandboxStatus,
  fetchSandboxTokenCandidates,
  fetchSandboxTokens,
  preflightSandboxReplay,
  promoteSandboxPreset,
  refreshSandboxToken,
  sandboxQueryKeys,
  updateSandboxPreset,
  updateSandboxReplay,
  updateSandboxToken,
  type SandboxReplayListOptions,
} from './sandbox-api';
import { fetchBotStrategies } from '@/lib/api';
import type {
  SandboxPresetCreateRequest,
  SandboxPresetListQuery,
  SandboxPresetUpdateRequest,
  SandboxReplayCreateRequest,
  SandboxReplayPreflightRequest,
  SandboxReplayStatus,
  SandboxReplayUpdateRequest,
  SandboxTokenCreateRequest,
  SandboxTokenUpdateRequest,
} from '@nexter/contracts';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

/** Historical replays are short; poll their progress every 5 s while active. */
export const SANDBOX_REPLAY_POLL_MS = 5_000;

/** Replay detail/history poll only while a replay is queued or running. */
export function sandboxReplayRefetchInterval(
  status: SandboxReplayStatus | undefined,
): number | false {
  return status === 'queued' || status === 'running' ? SANDBOX_REPLAY_POLL_MS : false;
}

export function sandboxReplayListRefetchInterval(
  replays: readonly { status: SandboxReplayStatus }[] | undefined,
): number | false {
  return replays?.some((replay) => sandboxReplayRefetchInterval(replay.status) !== false)
    ? SANDBOX_REPLAY_POLL_MS
    : false;
}

/** Invalidates every sandbox query after a mutation (list, detail and counts). */
export function invalidateSandboxQueries(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: sandboxQueryKeys.all }).then(() => undefined);
}

/**
 * Invalidates the token universe and its coverage. Replay setup reads both, so
 * a token add/patch/refresh updates the selection list without a page reload.
 * The replay preflight reads the same candles, so refreshing data must also
 * re-check the historical window.
 */
export function invalidateSandboxUniverseQueries(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: sandboxQueryKeys.tokens }),
    queryClient.invalidateQueries({ queryKey: sandboxQueryKeys.coverage }),
    queryClient.invalidateQueries({
      queryKey: [...sandboxQueryKeys.replayRoot, 'preflight'],
    }),
  ]).then(() => undefined);
}

/** Invalidates the whole replay prefix: list, detail, report and preflight. */
export function invalidateSandboxReplayQueries(queryClient: QueryClient): Promise<void> {
  return queryClient
    .invalidateQueries({ queryKey: sandboxQueryKeys.replayRoot })
    .then(() => undefined);
}

export function useSandboxStatus() {
  return useQuery({
    queryKey: sandboxQueryKeys.status,
    queryFn: fetchSandboxStatus,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** Built-in strategy registry for sandbox presets, wizard and report config. */
export function useSandboxStrategies() {
  return useQuery({
    queryKey: ['trading-bot-strategies'],
    queryFn: fetchBotStrategies,
    staleTime: 5 * 60_000,
  });
}

export function useSandboxTokens(enabled = true) {
  return useQuery({
    queryKey: sandboxQueryKeys.tokens,
    queryFn: fetchSandboxTokens,
    enabled,
    staleTime: 60_000,
  });
}

export function useSandboxTokenCandidates(enabled = true) {
  return useQuery({
    queryKey: sandboxQueryKeys.tokenCandidates,
    queryFn: fetchSandboxTokenCandidates,
    enabled,
    staleTime: 60_000,
  });
}

export function useSandboxCoverage(enabled = true) {
  return useQuery({
    queryKey: sandboxQueryKeys.coverage,
    queryFn: fetchSandboxCoverage,
    enabled,
    staleTime: 60_000,
  });
}

export function useSandboxPresets(
  query: SandboxPresetListQuery = { includeArchived: false },
  enabled = true,
) {
  return useQuery({
    queryKey: sandboxQueryKeys.presets(query.status ?? 'all', query.includeArchived ?? false),
    queryFn: () => fetchSandboxPresets(query),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
}

/** Invalidates the preset list after any preset mutation. */
function invalidateSandboxPresets(queryClient: QueryClient): Promise<void> {
  return queryClient
    .invalidateQueries({ queryKey: sandboxQueryKeys.presetsRoot })
    .then(() => undefined);
}

export function useCreateSandboxPreset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SandboxPresetCreateRequest) => createSandboxPreset(body),
    onSuccess: () => invalidateSandboxPresets(queryClient),
  });
}

export function useUpdateSandboxPreset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: SandboxPresetUpdateRequest }) =>
      updateSandboxPreset(id, body),
    onSuccess: () => invalidateSandboxPresets(queryClient),
  });
}

export function usePromoteSandboxPreset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, sourceRunId }: { id: string; sourceRunId?: string }) =>
      promoteSandboxPreset(id, sourceRunId),
    onSuccess: () => invalidateSandboxPresets(queryClient),
  });
}

export function useArchiveSandboxPreset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => archiveSandboxPreset(id),
    onSuccess: () => invalidateSandboxPresets(queryClient),
  });
}

export function useSandboxReplays(options: SandboxReplayListOptions = {}, enabled = true) {
  const status = options.status;
  const includeArchived = options.includeArchived ?? false;
  const limit = options.limit ?? 50;
  const offset = options.offset ?? 0;

  return useQuery({
    queryKey: sandboxQueryKeys.replays(status ?? 'all', includeArchived, limit, offset),
    queryFn: () => fetchSandboxReplays({ status, includeArchived, limit, offset }),
    enabled,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => sandboxReplayListRefetchInterval(query.state.data?.replays),
  });
}

export function useSandboxReplay(replayId: string | null, poll = true) {
  return useQuery({
    queryKey: sandboxQueryKeys.replay(replayId ?? 'none'),
    queryFn: () => fetchSandboxReplay(replayId as string),
    enabled: replayId !== null,
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      poll ? sandboxReplayRefetchInterval(query.state.data?.status) : false,
  });
}

/**
 * Read-only coverage gate. The form asks with `allowPartial: true` so the
 * response shows the exact shortened window a confirmed run would use.
 */
export function useSandboxReplayPreflight(payload: SandboxReplayPreflightRequest | null) {
  return useQuery({
    queryKey: sandboxQueryKeys.replayPreflight(
      payload?.tokenKeys ?? [],
      payload?.periodDays ?? 0,
      payload?.allowPartial ?? false,
    ),
    queryFn: () => preflightSandboxReplay(payload as SandboxReplayPreflightRequest),
    enabled: payload !== null,
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useSandboxReplayReport(replayId: string | null, enabled = true) {
  return useQuery({
    queryKey: sandboxQueryKeys.replayReport(replayId ?? 'none'),
    queryFn: () => fetchSandboxReplayReport(replayId as string),
    enabled: replayId !== null && enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useSandboxReplayChart(replayId: string | null, enabled = true) {
  return useQuery({
    queryKey: sandboxQueryKeys.replayChart(replayId ?? 'none'),
    queryFn: () => fetchSandboxReplayChart(replayId as string),
    enabled: replayId !== null && enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useSandboxReplayDecisions(
  replayId: string | null,
  tokenId: string | null,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: sandboxQueryKeys.replayDecisions(replayId ?? 'none', tokenId),
    queryFn: ({ pageParam }) =>
      fetchSandboxReplayDecisions(replayId as string, {
        tokenId: tokenId ?? undefined,
        limit: 100,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined,
    enabled: replayId !== null && enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useCreateSandboxReplay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SandboxReplayCreateRequest) => createSandboxReplay(body),
    onSuccess: () => invalidateSandboxReplayQueries(queryClient),
  });
}

export function useUpdateSandboxReplay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: SandboxReplayUpdateRequest }) =>
      updateSandboxReplay(id, body),
    onSuccess: () => invalidateSandboxReplayQueries(queryClient),
  });
}

export function useCancelSandboxReplay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (replayId: string) => cancelSandboxReplay(replayId),
    onSuccess: () => invalidateSandboxReplayQueries(queryClient),
  });
}

export function useArchiveSandboxReplay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (replayId: string) => archiveSandboxReplay(replayId),
    onSuccess: () => invalidateSandboxReplayQueries(queryClient),
  });
}

export function useCreateSandboxToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SandboxTokenCreateRequest) => createSandboxToken(body),
    onSuccess: () => invalidateSandboxUniverseQueries(queryClient),
  });
}

export function useUpdateSandboxToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { tokenId: string; body: SandboxTokenUpdateRequest }) =>
      updateSandboxToken(input.tokenId, input.body),
    onSuccess: () => invalidateSandboxUniverseQueries(queryClient),
  });
}

export function useRefreshSandboxToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tokenId: string) => refreshSandboxToken(tokenId),
    onSuccess: () => invalidateSandboxUniverseQueries(queryClient),
  });
}
