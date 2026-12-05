import { Decimal } from '../../shared/money/decimal';

/** Maximum USD notional that can be bought without the fee exceeding cash. */
export function affordableBuyUsd(targetUsd: Decimal, cashUsd: Decimal, feeBps: number): Decimal {
  const feeRate = new Decimal(Math.max(0, feeBps)).div(10_000);
  return Decimal.min(targetUsd, cashUsd.div(feeRate.plus(1)));
}

/** Positive USD cost of buying above the raw quote. */
export function buySlippageUsd(usd: Decimal, amount: Decimal, rawPrice: Decimal): Decimal {
  return usd.minus(amount.mul(rawPrice));
}

/** Positive USD cost of selling below the raw quote. */
export function sellSlippageUsd(amount: Decimal, rawPrice: Decimal, gross: Decimal): Decimal {
  return amount.mul(rawPrice).minus(gross);
}
