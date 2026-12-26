import { decimal } from '../../../shared/money/decimal';

export const ACTIVE_STATUSES = ['SUBMITTED', 'PENDING'] as const;
export const TRACKER_LOCK_KEY = '5712345678901234';

export function fromBaseUnits(value: string, decimals: number): string {
  return decimal(value).div(decimal('10').pow(decimals)).toFixed(decimals);
}

export function toBaseUnits(value: string, decimals: number): bigint {
  return BigInt(decimal(value).mul(decimal('10').pow(decimals)).toFixed(0));
}

export const TRACKING_ANOMALY_PREFIXES = ['SWAP_REPLACEMENT_', 'SWAP_TX_NOT_FOUND'];
export const RECEIPT_MISSING_CODE = 'SWAP_ACCOUNTING_RECEIPT_MISSING';

export function withoutTrackingAnomalies(errors: string[]): string[] {
  return errors.filter(
    (item) => !TRACKING_ANOMALY_PREFIXES.some((prefix) => item.startsWith(prefix)),
  );
}

export function receiptMissingAttempts(errors: string[]): number {
  let attempts = 0;

  for (const code of errors) {
    if (code === RECEIPT_MISSING_CODE) {
      attempts = Math.max(attempts, 1);
      continue;
    }

    if (code.startsWith(`${RECEIPT_MISSING_CODE}_`)) {
      const suffix = Number.parseInt(code.slice(RECEIPT_MISSING_CODE.length + 1), 10);
      if (Number.isSafeInteger(suffix) && suffix > attempts) attempts = suffix;
    }
  }

  return attempts;
}
