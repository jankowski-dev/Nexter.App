import { normalizeDecimalInput } from '@/lib/format';
import { Decimal } from 'decimal.js';

export type TradeInputUnit = 'stable' | 'token';

function trimmedPositive(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return null;
  return new Decimal(trimmed).gt(0) ? trimmed : null;
}

export function isPositivePrice(price: string | null | undefined): boolean {
  if (!price) return false;
  const trimmed = price.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return false;
  return new Decimal(trimmed).gt(0);
}

function positivePrice(price: string | null | undefined): Decimal | null {
  if (!isPositivePrice(price)) return null;
  return new Decimal((price as string).trim());
}

export function buyAmountIn(
  unit: TradeInputUnit,
  input: string,
  price: string | null | undefined,
  stableDecimals = 6,
): string | null {
  const value = trimmedPositive(input);
  if (!value) return null;
  if (unit === 'stable') return value;

  const parsedPrice = positivePrice(price);
  if (!parsedPrice) return null;
  const stable = new Decimal(value).mul(parsedPrice).toFixed(stableDecimals, Decimal.ROUND_DOWN);
  if (!new Decimal(stable).gt(0)) return null;
  return normalizeDecimalInput(stable);
}

export function convertTradeInput(
  value: string,
  from: TradeInputUnit,
  to: TradeInputUnit,
  price: string | null | undefined,
  stableDecimals = 6,
): string {
  if (from === to) return value;
  const amount = trimmedPositive(value);
  const parsedPrice = positivePrice(price);
  if (!amount || !parsedPrice) return '';

  if (from === 'stable') {
    const token = new Decimal(amount).div(parsedPrice).toFixed(8, Decimal.ROUND_DOWN);
    return new Decimal(token).gt(0) ? normalizeDecimalInput(token) : '';
  }

  const stable = new Decimal(amount).mul(parsedPrice).toFixed(stableDecimals, Decimal.ROUND_DOWN);
  return new Decimal(stable).gt(0) ? normalizeDecimalInput(stable) : '';
}
