import { BadRequestException } from '@nestjs/common';
import type { SwapToken } from '@nexter/contracts';
import { env } from '../../../shared/config/env';
import { Decimal, decimal } from '../../../shared/money/decimal';
import type { RuntimeSettings } from '../../settings/settings.service';
import { getSwapToken, isNativeToken } from '../token-registry';

export interface SwapMeta {
  ip?: string;
  userAgent?: string;
}

export const MAX_CALLDATA_LENGTH = 200_000;

export function toBaseUnits(amount: string, decimals: number): string {
  const value = decimal(amount);

  if (value.gte(new Decimal(10).pow(18))) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'amount is too large',
    });
  }

  const scaled = value.mul(new Decimal(10).pow(decimals));

  if (!scaled.isInteger()) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: `amount supports at most ${decimals} decimal places`,
    });
  }

  return scaled.toFixed(0);
}

export function fromBaseUnits(value: string, decimals: number): string {
  return new Decimal(value).div(new Decimal(10).pow(decimals)).toFixed(decimals);
}

export function fractionToPriceImpactBps(value: string | null): number | null {
  if (value === null) return null;

  try {
    const parsed = decimal(value);

    if (!parsed.isFinite() || parsed.lt(0)) return null;

    // Kyber routeSummary.priceImpact is a fraction (0.0015 = 0.15%).
    return Math.min(100_000, parsed.mul(10_000).toDecimalPlaces(0).toNumber());
  } catch {
    return null;
  }
}

export function usdToPriceImpactBps(
  amountInUsd: string | null,
  amountOutUsd: string | null,
): number | null {
  if (amountInUsd === null || amountOutUsd === null) return null;

  try {
    const input = decimal(amountInUsd);
    const output = decimal(amountOutUsd);

    if (input.lte(0) || output.lt(0)) return null;

    const difference = input.minus(output);
    if (difference.lte(0)) return 0;

    return Math.min(100_000, difference.div(input).mul(10_000).toDecimalPlaces(0).toNumber());
  } catch {
    return null;
  }
}

/**
 * Some Kyber routes omit `priceImpact`. Comparing the provider's input/output
 * USD values is not a price-impact signal when the provider values the output
 * token with a stale price, so fall back to our own market quote.
 */
export function quoteImpactBps(inputUsd: Decimal, outputUsd: Decimal): number | null {
  if (inputUsd.lte(0) || outputUsd.lt(0)) return null;
  const difference = inputUsd.minus(outputUsd);
  if (difference.lte(0)) return 0;
  return Math.min(100_000, difference.div(inputUsd).mul(10_000).toDecimalPlaces(0).toNumber());
}

export function normalizeAddress(value: string): string {
  return value.toLowerCase();
}

export function tokenFor(address: string, chain: string, symbol: string): SwapToken {
  return (
    getSwapToken(chain, address) ?? {
      symbol,
      name: symbol,
      address,
      decimals: 18,
      native: isNativeToken(address),
    }
  );
}

export function swapLimits(runtime: RuntimeSettings) {
  const maxSlippageBps = Math.min(runtime.swapMaxSlippageBps, env.SWAP_MAX_SLIPPAGE_BPS);
  return {
    maxSlippageBps,
    defaultSlippageBps: Math.min(runtime.swapDefaultSlippageBps, maxSlippageBps),
    maxPriceImpactBps: Math.min(runtime.swapMaxPriceImpactBps, env.SWAP_MAX_PRICE_IMPACT_BPS),
    maxGasUsd: Math.min(runtime.swapMaxGasUsd, Number(env.SWAP_MAX_GAS_USD)),
    quoteTtlSeconds: Math.min(runtime.swapQuoteTtlSeconds, env.SWAP_QUOTE_TTL_SECONDS),
  };
}
