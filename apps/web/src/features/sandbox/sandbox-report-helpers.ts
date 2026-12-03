import { formatDateTime, formatPrice } from '@/lib/format';

/** Formats the numeric epoch-ms timestamps of the replay report contract. */
export function formatSandboxReportTimestamp(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  return formatDateTime(new Date(ms).toISOString());
}

export function formatSandboxPercentPlain(value: string): string {
  return `${value}%`;
}

/** Position price formatting for the replay report tables. */
export function sandboxReportPrice(value: string | null): string {
  return value === null ? '—' : formatPrice(value);
}
