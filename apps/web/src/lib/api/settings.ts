import {
  aiSettingsSchema,
  aiTestResponseSchema,
  dataQualityReportSchema,
  settingsSchema,
  systemStatusSchema,
  tokenSettingsSchema,
  type AiSettings,
  type AiTestResponse,
  type UpdateAiSettingsRequest,
  type DataQualityReport,
  type Settings,
  type SystemStatus,
  type TokenSettings,
  type UpdateSettingsRequest,
  type UpdateTokenSettingsRequest,
} from '@nexter/contracts';
import { apiFetch, apiPatch, apiPost, apiPut } from './core';

export async function fetchAiSettings(): Promise<AiSettings> {
  return apiFetch('/api/v1/settings/ai', {}, aiSettingsSchema);
}

export async function updateAiSettings(body: UpdateAiSettingsRequest): Promise<AiSettings> {
  return apiPut('/api/v1/settings/ai', body, aiSettingsSchema);
}

export async function testAiConnection(): Promise<AiTestResponse> {
  return apiPost('/api/v1/settings/ai/test', {}, aiTestResponseSchema);
}

export async function fetchSettings(): Promise<Settings> {
  return apiFetch('/api/v1/settings', {}, settingsSchema);
}

export async function fetchTokenSettings(): Promise<TokenSettings> {
  return apiFetch('/api/v1/settings/tokens', {}, tokenSettingsSchema);
}

export async function updateTokenSettings(
  body: UpdateTokenSettingsRequest,
): Promise<TokenSettings> {
  return apiPatch('/api/v1/settings/tokens', body, tokenSettingsSchema);
}

export async function fetchSystemStatus(): Promise<SystemStatus> {
  return apiFetch('/api/v1/settings/system-status', {}, systemStatusSchema);
}

export async function fetchDataQuality(): Promise<DataQualityReport> {
  return apiFetch('/api/v1/settings/data-quality', {}, dataQualityReportSchema);
}

export async function updateSettings(body: UpdateSettingsRequest): Promise<Settings> {
  return apiPatch('/api/v1/settings', body, settingsSchema);
}
