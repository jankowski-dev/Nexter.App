import { normalizeDecimalInput } from '@/lib/format';
import { Decimal } from 'decimal.js';
import { buyAmountIn, isPositivePrice, type TradeInputUnit } from './trade-amount';

export const DELAYED_SHIFT_MIN = 0;
export const DELAYED_SHIFT_MAX = 90;
export const DELAYED_SHIFT_DEFAULT = 5;

function isPositiveValue(value: string): boolean {
  const trimmed = value.trim();
  return /^\d+(?:\.\d+)?$/.test(trimmed) && new Decimal(trimmed).gt(0);
}

export function clampDelayedShift(value: number): number {
  if (!Number.isFinite(value)) return DELAYED_SHIFT_DEFAULT;
  return Math.min(DELAYED_SHIFT_MAX, Math.max(DELAYED_SHIFT_MIN, Math.round(value)));
}

export function delayedTriggerPrice(
  currentPrice: string | null | undefined,
  shiftPct: number,
): string | null {
  if (!isPositivePrice(currentPrice)) return null;
  const shift = clampDelayedShift(shiftPct);
  const price = new Decimal((currentPrice as string).trim())
    .mul(100 - shift)
    .div(100)
    .toFixed(12);
  const normalized = normalizeDecimalInput(price);
  return new Decimal(normalized).gt(0) ? normalized : null;
}

export function syncBuyFromUsd(
  amountUsd: string,
  price: string | null | undefined,
  _stableDecimals = 6,
): { amountUsd: string; tokenAmount: string } {
  const primary = amountUsd.trim();
  if (!isPositiveValue(primary)) return { amountUsd: '', tokenAmount: '' };
  if (!isPositivePrice(price)) return { amountUsd: primary, tokenAmount: '' };
  const tokenAmount = new Decimal(primary)
    .div((price as string).trim())
    .toFixed(8, Decimal.ROUND_DOWN);
  return {
    amountUsd: primary,
    tokenAmount: new Decimal(tokenAmount).gt(0) ? normalizeDecimalInput(tokenAmount) : '',
  };
}

export function syncBuyFromToken(
  tokenAmount: string,
  price: string | null | undefined,
  stableDecimals = 6,
): { amountUsd: string; tokenAmount: string } {
  const primary = tokenAmount.trim();
  if (!isPositiveValue(primary)) return { amountUsd: '', tokenAmount: '' };
  const unit: TradeInputUnit = 'token';
  const amountUsd = buyAmountIn(unit, primary, price, stableDecimals);
  return { amountUsd: amountUsd ?? '', tokenAmount: primary };
}

export function syncSellFromToken(
  tokenAmount: string,
  price: string | null | undefined,
): { tokenAmount: string; usdAmount: string } {
  const primary = tokenAmount.trim();
  if (!isPositiveValue(primary)) return { tokenAmount: '', usdAmount: '' };
  if (!isPositivePrice(price)) return { tokenAmount: primary, usdAmount: '' };
  const usd = new Decimal(primary)
    .mul((price as string).trim())
    .toFixed(6, Decimal.ROUND_DOWN);
  return {
    tokenAmount: primary,
    usdAmount: new Decimal(usd).gt(0) ? normalizeDecimalInput(usd) : '',
  };
}

export function syncSellFromUsd(
  usdAmount: string,
  price: string | null | undefined,
): { tokenAmount: string; usdAmount: string } {
  const primary = usdAmount.trim();
  if (!isPositiveValue(primary)) return { tokenAmount: '', usdAmount: '' };
  if (!isPositivePrice(price)) return { tokenAmount: '', usdAmount: primary };
  const tokens = new Decimal(primary)
    .div((price as string).trim())
    .toFixed(8, Decimal.ROUND_DOWN);
  return {
    tokenAmount: new Decimal(tokens).gt(0) ? normalizeDecimalInput(tokens) : '',
    usdAmount: primary,
  };
}
