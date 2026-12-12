import { Decimal } from 'decimal.js';
import { formatTokenAmount } from './format';

function isPositiveDecimal(value: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(value) && Number(value) > 0;
}

/**
 * Small-priced tokens are hard to quote with long fractional inputs. Round
 * down so a sell never exceeds the balance: whole tokens at or below $0.10,
 * two decimals above that. If the rounded value would be zero, keep the
 * original amount so a tiny remainder is not silently lost.
 */
export function roundTokenAmount(value: string, priceUsd: string | null): string {
  if (!priceUsd || !isPositiveDecimal(priceUsd)) return value;
  const amount = new Decimal(value);
  if (new Decimal(priceUsd).lte('0.1')) {
    const rounded = amount.toDecimalPlaces(0, Decimal.ROUND_DOWN);
    return rounded.gt(0) ? rounded.toFixed(0) : amount.toString();
  }
  const rounded = amount.toDecimalPlaces(2, Decimal.ROUND_DOWN);
  return rounded.gt(0) ? rounded.toFixed(2) : amount.toString();
}

export function formatTokenAmountForPrice(value: string, priceUsd: string | null): string {
  if (!priceUsd || !isPositiveDecimal(priceUsd)) return formatTokenAmount(value, 8);
  const digits = new Decimal(priceUsd).lte('0.1') ? 0 : 2;
  const rounded = new Decimal(value).toDecimalPlaces(digits, Decimal.ROUND_DOWN);
  if (!rounded.gt(0)) return formatTokenAmount(value, 8);
  return formatTokenAmount(rounded.toFixed(), digits);
}

/**
 * Table-friendly token quantities: cheap or large amounts lose fractional
 * noise (thousands -> 1 decimal, tens of thousands+ -> whole tokens), while
 * expensive tokens keep two decimals. Round down so displayed amounts never
 * exceed the actual balance.
 */
export function formatTokenAmountForTrade(value: string, priceUsd: string | null): string {
  const amount = new Decimal(value);
  const price = priceUsd && isPositiveDecimal(priceUsd) ? new Decimal(priceUsd) : null;
  const digits = price && price.lte('0.1') ? 0 : amount.gte(10_000) ? 0 : amount.gte(1_000) ? 1 : 2;
  const rounded = amount.toDecimalPlaces(digits, Decimal.ROUND_DOWN);
  if (!rounded.gt(0)) return formatTokenAmount(value, 8);
  return formatTokenAmount(rounded.toFixed(), digits);
}
