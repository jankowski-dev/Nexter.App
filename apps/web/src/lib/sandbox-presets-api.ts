import { apiFetch } from '@/lib/api';
import {
  sandboxPresetListResponseSchema,
  type SandboxPresetListQuery,
  type SandboxPresetListResponse,
} from '@nexter/contracts';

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
