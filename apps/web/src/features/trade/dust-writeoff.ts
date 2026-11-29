import { Decimal } from 'decimal.js';

/** A remainder worth less than this is treated as dust, not a tradable position. */
export const DUST_WRITE_OFF_MAX_USD = new Decimal('0.10');

/**
 * Value of the remaining lot. Prefer the live price; if no quote is available,
 * fall back to the remaining cost basis so the owner can still close obvious
 * dust. `null` means there is no remaining position.
 */
export function dustRemainingValue(
  remainingAmount: string,
  priceUsd: string | null | undefined,
  remainingCostBasisUsd: string,
): Decimal | null {
  try {
    const remaining = new Decimal(remainingAmount);
    if (remaining.lte(0)) return null;
    if (priceUsd) {
      const price = new Decimal(priceUsd);
      if (price.gt(0)) return remaining.mul(price);
    }
    return new Decimal(remainingCostBasisUsd);
  } catch {
    return null;
  }
}

export function canWriteOffDust(
  remainingAmount: string,
  priceUsd: string | null | undefined,
  remainingCostBasisUsd: string,
): boolean {
  const value = dustRemainingValue(remainingAmount, priceUsd, remainingCostBasisUsd);
  return value !== null && value.lte(DUST_WRITE_OFF_MAX_USD);
}
