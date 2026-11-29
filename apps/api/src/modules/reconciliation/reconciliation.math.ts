import { Decimal, decimal } from '../../shared/money/decimal';

/** On-chain/ledger differences below this USD value are treated as dust. */
export const RECONCILIATION_DUST_MAX_USD = new Decimal('0.10');

/**
 * A dust write-off removes the ledger lot but the token may still sit in the
 * wallet because moving sub-cent value costs more than the value itself.
 * Do not turn that known remainder into a permanent reconciliation alarm.
 */
export function isDustDelta(delta: Decimal, priceUsd: string | null | undefined): boolean {
  if (!priceUsd) return false;
  try {
    const price = decimal(priceUsd);
    return price.gt(0) && delta.abs().mul(price).lte(RECONCILIATION_DUST_MAX_USD);
  } catch {
    return false;
  }
}
