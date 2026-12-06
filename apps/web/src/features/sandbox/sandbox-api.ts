import { ApiError, apiFetch, apiPatch, apiPost, saveBlobToFiles } from '@/lib/api';
import { notifyUnauthorized } from '@/lib/auth-events';
import { sandboxReplayReportFileName } from './sandbox-replay-helpers';
import {
  errorEnvelopeSchema,
  sandboxCoverageResponseSchema,
  sandboxPresetListResponseSchema,
  sandboxPresetSchema,
  sandboxReplayChartResponseSchema,
  sandboxReplayCreateRequestSchema,
  sandboxReplayDecisionsResponseSchema,
  sandboxReplayDetailSchema,
  sandboxReplayListResponseSchema,
  sandboxReplayPreflightRequestSchema,
  sandboxReplayPreflightResponseSchema,
  sandboxReplayReportResponseSchema,
  sandboxStatusSchema,
  sandboxTokenCandidatesResponseSchema,
  sandboxTokenCreateRequestSchema,
  sandboxTokenRefreshResponseSchema,
  sandboxTokenSchema,
  sandboxTokensResponseSchema,
  type SandboxCoverageResponse,
  type SandboxPreset,
  type SandboxPresetCreateRequest,
  type SandboxPresetListQuery,
  type SandboxPresetListResponse,
  type SandboxPresetUpdateRequest,
  type SandboxReplayChartResponse,
  type SandboxReplayCreateRequest,
  type SandboxReplayDecisionsQuery,
  type SandboxReplayDecisionsResponse,
  type SandboxReplayDetail,
  type SandboxReplayListResponse,
  type SandboxReplayPreflightRequest,
  type SandboxReplayPreflightResponse,
  type SandboxReplayReportResponse,
  type SandboxReplayStatus,
  type SandboxReplayUpdateRequest,
  type SandboxStatus,
  type SandboxToken,
  type SandboxTokenCandidatesResponse,
  type SandboxTokenCreateRequest,
  type SandboxTokenRefreshResponse,
  type SandboxTokensResponse,
  type SandboxTokenUpdateRequest,
} from '@nexter/contracts';

/** React Query keys for the factory sandbox; one prefix invalidates the page. */
export const sandboxQueryKeys = {
  all: ['sandbox'] as const,
  status: ['sandbox', 'status'] as const,
  tokens: ['sandbox', 'tokens'] as const,
  tokenCandidates: ['sandbox', 'token-candidates'] as const,
  coverage: ['sandbox', 'coverage'] as const,
  /** Prefix shared by every replay query (list, detail, report, preflight). */
  replayRoot: ['sandbox', 'replay'] as const,
  replays: (
    status: SandboxReplayStatus | 'all',
    includeArchived: boolean,
    limit: number,
    offset: number,
  ) => ['sandbox', 'replay', 'list', status, includeArchived, limit, offset] as const,
  replay: (replayId: string) => ['sandbox', 'replay', replayId] as const,
  replayReport: (replayId: string) => ['sandbox', 'replay', replayId, 'report'] as const,
  replayChart: (replayId: string) => ['sandbox', 'replay', replayId, 'chart'] as const,
  replayDecisions: (replayId: string, tokenId: string | null) =>
    ['sandbox', 'replay', replayId, 'decisions', tokenId ?? 'all'] as const,
  replayPreflight: (tokenKeys: readonly string[], periodDays: number, allowPartial: boolean) =>
    ['sandbox', 'replay', 'preflight', tokenKeys.join('|'), periodDays, allowPartial] as const,
  presetsRoot: ['sandbox', 'presets'] as const,
  presets: (status: string, includeArchived: boolean) =>
    ['sandbox', 'presets', status, includeArchived] as const,
};

export function fetchSandboxPresets(
  query: SandboxPresetListQuery = { includeArchived: false },
): Promise<SandboxPresetListResponse> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.strategyKey) params.set('strategyKey', query.strategyKey);
  if (query.includeArchived) params.set('includeArchived', 'true');
  const suffix = params.toString();
  return apiFetch(
    `/api/v1/sandbox/presets${suffix ? `?${suffix}` : ''}`,
    {},
    sandboxPresetListResponseSchema,
  );
}

export function createSandboxPreset(body: SandboxPresetCreateRequest): Promise<SandboxPreset> {
  return apiPost('/api/v1/sandbox/presets', body, sandboxPresetSchema);
}

export function updateSandboxPreset(
  id: string,
  body: SandboxPresetUpdateRequest,
): Promise<SandboxPreset> {
  return apiPatch(`/api/v1/sandbox/presets/${id}`, body, sandboxPresetSchema);
}

export function promoteSandboxPreset(id: string, sourceRunId?: string): Promise<SandboxPreset> {
  return apiPost(
    `/api/v1/sandbox/presets/${id}/promote`,
    sourceRunId ? { sourceRunId } : {},
    sandboxPresetSchema,
  );
}

export function archiveSandboxPreset(id: string): Promise<SandboxPreset> {
  return apiPost(`/api/v1/sandbox/presets/${id}/archive`, {}, sandboxPresetSchema);
}

export function fetchSandboxStatus(): Promise<SandboxStatus> {
  return apiFetch('/api/v1/sandbox/status', {}, sandboxStatusSchema);
}

export function fetchSandboxTokens(): Promise<SandboxTokensResponse> {
  return apiFetch('/api/v1/sandbox/tokens', {}, sandboxTokensResponseSchema);
}

export function fetchSandboxTokenCandidates(): Promise<SandboxTokenCandidatesResponse> {
  return apiFetch('/api/v1/sandbox/tokens/candidates', {}, sandboxTokenCandidatesResponseSchema);
}

export function fetchSandboxCoverage(): Promise<SandboxCoverageResponse> {
  return apiFetch('/api/v1/sandbox/coverage', {}, sandboxCoverageResponseSchema);
}

export function createSandboxToken(body: SandboxTokenCreateRequest): Promise<SandboxToken> {
  return apiPost(
    '/api/v1/sandbox/tokens',
    sandboxTokenCreateRequestSchema.parse(body),
    sandboxTokenSchema,
  );
}

export function updateSandboxToken(
  tokenId: string,
  body: SandboxTokenUpdateRequest,
): Promise<SandboxToken> {
  return apiPatch(`/api/v1/sandbox/tokens/${tokenId}`, body, sandboxTokenSchema);
}

export function refreshSandboxToken(tokenId: string): Promise<SandboxTokenRefreshResponse> {
  return apiPost(
    `/api/v1/sandbox/tokens/${tokenId}/refresh`,
    {},
    sandboxTokenRefreshResponseSchema,
  );
}

export interface SandboxReplayListOptions {
  status?: SandboxReplayStatus;
  includeArchived?: boolean;
  limit?: number;
  offset?: number;
}

/** Read-only coverage gate for a historical replay; never mutates data. */
export function preflightSandboxReplay(
  body: SandboxReplayPreflightRequest,
): Promise<SandboxReplayPreflightResponse> {
  return apiPost(
    '/api/v1/sandbox/replays/preflight',
    sandboxReplayPreflightRequestSchema.parse(body),
    sandboxReplayPreflightResponseSchema,
  );
}

/** Queues a bounded historical replay (202); the worker executes it. */
export function createSandboxReplay(
  body: SandboxReplayCreateRequest,
): Promise<SandboxReplayDetail> {
  return apiPost(
    '/api/v1/sandbox/replays',
    sandboxReplayCreateRequestSchema.parse(body),
    sandboxReplayDetailSchema,
  );
}

export function fetchSandboxReplays(
  options: SandboxReplayListOptions = {},
): Promise<SandboxReplayListResponse> {
  const params = new URLSearchParams();
  if (options.status) params.set('status', options.status);
  params.set('includeArchived', options.includeArchived ? 'true' : 'false');
  params.set('limit', String(options.limit ?? 50));
  params.set('offset', String(options.offset ?? 0));
  return apiFetch(
    `/api/v1/sandbox/replays?${params.toString()}`,
    {},
    sandboxReplayListResponseSchema,
  );
}

export function updateSandboxReplay(
  replayId: string,
  body: SandboxReplayUpdateRequest,
): Promise<SandboxReplayDetail> {
  return apiPatch(`/api/v1/sandbox/replays/${replayId}`, body, sandboxReplayDetailSchema);
}

export function fetchSandboxReplay(replayId: string): Promise<SandboxReplayDetail> {
  return apiFetch(`/api/v1/sandbox/replays/${replayId}`, {}, sandboxReplayDetailSchema);
}

export function cancelSandboxReplay(replayId: string): Promise<SandboxReplayDetail> {
  return apiPost(`/api/v1/sandbox/replays/${replayId}/cancel`, {}, sandboxReplayDetailSchema);
}

export function archiveSandboxReplay(replayId: string): Promise<SandboxReplayDetail> {
  return apiPost(`/api/v1/sandbox/replays/${replayId}/archive`, {}, sandboxReplayDetailSchema);
}

export function fetchSandboxReplayReport(replayId: string): Promise<SandboxReplayReportResponse> {
  return apiFetch(
    `/api/v1/sandbox/replays/${replayId}/report.json`,
    {},
    sandboxReplayReportResponseSchema,
  );
}

export function fetchSandboxReplayChart(replayId: string): Promise<SandboxReplayChartResponse> {
  return apiFetch(
    `/api/v1/sandbox/replays/${replayId}/chart`,
    {},
    sandboxReplayChartResponseSchema,
  );
}

export function fetchSandboxReplayDecisions(
  replayId: string,
  query: Partial<SandboxReplayDecisionsQuery> = {},
): Promise<SandboxReplayDecisionsResponse> {
  const params = new URLSearchParams();
  params.set('limit', String(query.limit ?? 100));
  params.set('offset', String(query.offset ?? 0));
  if (query.tokenId) params.set('tokenId', query.tokenId);
  return apiFetch(
    `/api/v1/sandbox/replays/${replayId}/decisions?${params.toString()}`,
    {},
    sandboxReplayDecisionsResponseSchema,
  );
}

async function sandboxDownloadError(response: Response): Promise<ApiError> {
  let payload: unknown = null;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    payload = null;
  }

  const parsed = errorEnvelopeSchema.safeParse(payload);
  if (parsed.success) {
    if (response.status === 401) notifyUnauthorized();
    return new ApiError(
      parsed.data.error.code,
      parsed.data.error.message,
      parsed.data.error.requestId,
      parsed.data.error.details,
    );
  }

  if (response.status === 401) notifyUnauthorized();
  return new ApiError('HTTP_ERROR', `Не удалось скачать отчёт (HTTP ${response.status})`);
}

function triggerSandboxDownload(content: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Downloads the deterministic replay report as JSON or the detailed PDF. */
async function fetchSandboxReplayReportBlob(
  replayId: string,
  format: 'json' | 'pdf',
): Promise<{ blob: Blob; fileName: string }> {
  if (format === 'json') {
    const response = await fetchSandboxReplayReport(replayId);
    return {
      blob: new Blob([`${JSON.stringify(response, null, 2)}\n`], { type: 'application/json' }),
      fileName: sandboxReplayReportFileName(replayId, 'json'),
    };
  }

  const response = await fetch(`/api/v1/sandbox/replays/${replayId}/report.pdf`, {
    credentials: 'include',
    headers: { Accept: 'application/pdf' },
  });
  if (!response.ok) throw await sandboxDownloadError(response);
  return {
    blob: await response.blob(),
    fileName: sandboxReplayReportFileName(replayId, 'pdf'),
  };
}

export async function downloadSandboxReplayReport(
  replayId: string,
  format: 'json' | 'pdf',
): Promise<void> {
  const { blob, fileName } = await fetchSandboxReplayReportBlob(replayId, format);
  triggerSandboxDownload(blob, fileName);
}

export async function saveSandboxReplayReportToFiles(
  replayId: string,
  format: 'json' | 'pdf',
): Promise<void> {
  const { blob, fileName } = await fetchSandboxReplayReportBlob(replayId, format);
  await saveBlobToFiles({
    name: fileName,
    mimeType: format === 'json' ? 'application/json' : 'application/pdf',
    blob,
    sourceKind: 'sandbox_report',
    sourceId: replayId,
  });
}
