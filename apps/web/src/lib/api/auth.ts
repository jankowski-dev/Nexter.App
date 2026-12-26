import { authMeResponseSchema, stepUpResponseSchema, type StepUpResponse } from '@nexter/contracts';
import { apiFetch, apiPost } from './core';

export async function fetchMe() {
  return apiFetch('/api/v1/auth/me', {}, authMeResponseSchema);
}

export async function stepUp(code: string): Promise<StepUpResponse> {
  return apiPost('/api/v1/auth/step-up', { code }, stepUpResponseSchema);
}
