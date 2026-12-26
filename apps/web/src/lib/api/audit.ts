import { auditLogResponseSchema, type AuditLogResponse } from '@nexter/contracts';
import { apiFetch, queryString } from './core';

export async function fetchAuditLog(
  params: {
    limit?: number;
    cursor?: string;
    action?: string;
    entityType?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<AuditLogResponse> {
  return apiFetch(`/api/v1/audit-log${queryString(params)}`, {}, auditLogResponseSchema);
}
