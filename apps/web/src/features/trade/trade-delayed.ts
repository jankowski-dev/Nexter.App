import { normalizeDecimalInput } from '@/lib/format';
import { Decimal } from 'decimal.js';
import type { TradeInputUnit } from './trade-amount';

export interface DelayedDraft {
  amountUsd: string;
  triggerPrice: string;
  quantity: string;
  unit: TradeInputUnit;
}

export interface ValidatedDelayedOrder {
  amountUsd: string;
  triggerPrice: string;
  quantity: string;
}

function positive(value: string): boolean {
  const trimmed = value.trim();
  return /^\d+(?:\.\d+)?$/.test(trimmed) && Number(trimmed) > 0;
}

function quantityFromAmount(amountUsd: string, price: string): string {
  const value = new Decimal(amountUsd.trim()).div(price.trim()).toFixed(8);
  return normalizeDecimalInput(value);
}

function amountFromQuantity(quantity: string, price: string): string {
  const value = new Decimal(quantity.trim()).mul(price.trim()).toFixed(6);
  return normalizeDecimalInput(value);
}

export function editDelayedAmount(draft: DelayedDraft, value: string): DelayedDraft {
  if (!positive(value)) {
    return { ...draft, amountUsd: value, quantity: '' };
  }
  if (!positive(draft.triggerPrice)) {
    return { ...draft, amountUsd: value };
  }
  return {
    ...draft,
    amountUsd: value,
    quantity: quantityFromAmount(value, draft.triggerPrice),
  };
}

export function editDelayedQuantity(draft: DelayedDraft, value: string): DelayedDraft {
  if (!positive(value)) {
    return { ...draft, quantity: value, amountUsd: '' };
  }
  if (!positive(draft.triggerPrice)) {
    return { ...draft, quantity: value };
  }
  return {
    ...draft,
    quantity: value,
    amountUsd: amountFromQuantity(value, draft.triggerPrice),
  };
}

export function editDelayedPrice(draft: DelayedDraft, value: string): DelayedDraft {
  if (!positive(value)) {
    return { ...draft, triggerPrice: value };
  }
  if (draft.unit === 'token') {
    if (!positive(draft.quantity)) return { ...draft, triggerPrice: value };
    return {
      ...draft,
      triggerPrice: value,
      amountUsd: amountFromQuantity(draft.quantity, value),
    };
  }
  if (positive(draft.amountUsd)) {
    return {
      ...draft,
      triggerPrice: value,
      quantity: quantityFromAmount(draft.amountUsd, value),
    };
  }
  if (positive(draft.quantity)) {
    return {
      ...draft,
      triggerPrice: value,
      amountUsd: amountFromQuantity(draft.quantity, value),
    };
  }
  return { ...draft, triggerPrice: value };
}

export function toggleDelayedUnit(
  draft: DelayedDraft,
  marketPrice: string | null | undefined,
): DelayedDraft {
  const price = positive(draft.triggerPrice)
    ? draft.triggerPrice
    : marketPrice && positive(marketPrice)
      ? marketPrice
      : null;

  if (draft.unit === 'stable') {
    const quantity =
      price && positive(draft.amountUsd)
        ? quantityFromAmount(draft.amountUsd, price)
        : draft.quantity;
    return { ...draft, unit: 'token', quantity };
  }

  const amountUsd =
    price && positive(draft.quantity) ? amountFromQuantity(draft.quantity, price) : draft.amountUsd;
  return { ...draft, unit: 'stable', amountUsd };
}

export function validateDelayedOrder(draft: DelayedDraft): ValidatedDelayedOrder | null {
  if (!positive(draft.triggerPrice)) return null;
  const triggerPrice = draft.triggerPrice.trim();

  if (draft.unit === 'token') {
    if (!positive(draft.quantity)) return null;
    const quantity = draft.quantity.trim();
    return {
      amountUsd: amountFromQuantity(quantity, triggerPrice),
      triggerPrice,
      quantity,
    };
  }

  if (!positive(draft.amountUsd)) return null;
  const amountUsd = draft.amountUsd.trim();
  return {
    amountUsd,
    triggerPrice,
    quantity: positive(draft.quantity)
      ? draft.quantity.trim()
      : quantityFromAmount(amountUsd, triggerPrice),
  };
}
