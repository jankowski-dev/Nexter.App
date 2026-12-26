import {
  vaultConfigSchema,
  vaultItemSchema,
  vaultResponseSchema,
  type VaultConfig,
  type VaultInitializeRequest,
  type VaultItem,
  type VaultItemCreateRequest,
  type VaultItemUpdateRequest,
  type VaultResponse,
} from '@nexter/contracts';
import { apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchVault(includeArchived = false): Promise<VaultResponse> {
  return apiFetch(`/api/v1/vault${queryString({ includeArchived })}`, {}, vaultResponseSchema);
}

export async function initializeVault(body: VaultInitializeRequest): Promise<VaultConfig> {
  return apiPost('/api/v1/vault/initialize', body, vaultConfigSchema);
}

export async function createVaultItem(body: VaultItemCreateRequest): Promise<VaultItem> {
  return apiPost('/api/v1/vault/items', body, vaultItemSchema);
}

export async function updateVaultItem(
  id: string,
  body: VaultItemUpdateRequest,
): Promise<VaultItem> {
  return apiPatch(`/api/v1/vault/items/${id}`, body, vaultItemSchema);
}
