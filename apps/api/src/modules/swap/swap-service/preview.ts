import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { SwapPreview, SwapQuoteRequest } from '@nexter/contracts';
import type { SettingsService } from '../../settings/settings.service';
import type { KyberRouteResult, KyberSwapClient } from '../kyber-swap.client';
import { normalizeUsd } from '../swap-step-up';
import { getSwapChain, getSwapToken, isCashEquivalentSymbol } from '../token-registry';
import { assertSwapEnabled, assertSwapWallet } from './access';
import type { SwapMarketImpact } from './market-impact';
import type { SwapProviderGuard } from './provider-guard';
import { routeCacheKey, type SwapRouteCache } from './route-cache';
import {
  fractionToPriceImpactBps,
  fromBaseUnits,
  normalizeAddress,
  swapLimits,
  toBaseUnits,
  usdToPriceImpactBps,
} from './shared';

const PREVIEW_CACHE_TTL_MS = 10_000;

export class SwapPreviewOperations {
  private readonly previewCache = new Map<string, { expiresAt: number; value: SwapPreview }>();

  constructor(
    private readonly kyber: KyberSwapClient,
    private readonly settings: SettingsService,
    private readonly providerGuard: SwapProviderGuard,
    private readonly routeCache: SwapRouteCache,
    private readonly marketImpact: SwapMarketImpact,
  ) {}

  async preview(input: SwapQuoteRequest): Promise<SwapPreview> {
    assertSwapEnabled();

    const chain = getSwapChain(input.chain);
    if (!chain) {
      throw new BadRequestException({
        code: 'SWAP_CHAIN_UNSUPPORTED',
        message: 'This chain is not enabled for swaps',
      });
    }

    const tokenIn = getSwapToken(input.chain, input.tokenIn);
    const tokenOut = getSwapToken(input.chain, input.tokenOut);

    if (!tokenIn || !tokenOut) {
      throw new BadRequestException({
        code: 'SWAP_TOKEN_NOT_ALLOWED',
        message: 'One or both tokens are not in the allowlist',
      });
    }

    assertSwapWallet(input.walletAddress);

    const runtime = await this.settings.getRuntime();
    const limits = swapLimits(runtime);
    const slippageBps = input.slippageBps ?? limits.defaultSlippageBps;
    if (slippageBps > limits.maxSlippageBps) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `slippageBps must be at most ${limits.maxSlippageBps}`,
      });
    }

    const amountInBase = toBaseUnits(input.amountIn, tokenIn.decimals);
    const cacheKey = routeCacheKey({
      chain: input.chain,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      amountInBase,
      slippageBps,
      walletAddress: input.walletAddress,
    });
    const cached = this.previewCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    let route: KyberRouteResult;

    try {
      this.providerGuard.assertProviderCooldown();
      route = await this.routeCache.getRouteWithCache(cacheKey, () =>
        this.kyber.getRoutes({
          chain: input.chain,
          tokenIn: tokenIn.address,
          tokenOut: tokenOut.address,
          amountInBase,
          walletAddress: input.walletAddress,
          slippageBps,
        }),
      );
      this.providerGuard.clearProviderCooldown();
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.providerGuard.noteProviderError(error);
      throw this.providerGuard.providerError(error, 'SWAP_QUOTE_FAILED');
    }

    if (route.amountIn !== amountInBase) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider amountIn does not match the requested amount',
      });
    }

    const amountOutBase = route.amountOut;
    if (!/^\d+$/.test(amountOutBase) || amountOutBase.length > 36 || BigInt(amountOutBase) <= 0n) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider returned an invalid output amount',
      });
    }

    if (!/^0x[0-9a-fA-F]{40}$/.test(route.routerAddress)) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider returned an invalid router address',
      });
    }

    const routeIn = route.routeSummary.tokenIn;
    const routeOut = route.routeSummary.tokenOut;

    if (
      typeof routeIn !== 'string' ||
      normalizeAddress(routeIn) !== normalizeAddress(tokenIn.address)
    ) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider route tokenIn does not match the request',
      });
    }

    if (
      typeof routeOut !== 'string' ||
      normalizeAddress(routeOut) !== normalizeAddress(tokenOut.address)
    ) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider route tokenOut does not match the request',
      });
    }

    const amountInUsd = normalizeUsd(route.amountInUsd);
    if (!amountInUsd) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider did not return a valid input USD value',
      });
    }
    const amountOutUsd = normalizeUsd(route.amountOutUsd);

    if (!amountOutUsd && !isCashEquivalentSymbol(tokenOut.symbol)) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider did not return a valid output USD value',
        details: { reason: 'SWAP_OUTPUT_USD_MISSING' },
      });
    }

    const providerImpactBps = fractionToPriceImpactBps(route.priceImpact);
    const marketImpactBps = await this.marketImpact.marketPriceImpactBps(
      input.chain,
      tokenIn,
      tokenOut,
      input.amountIn,
      fromBaseUnits(amountOutBase, tokenOut.decimals),
      amountInUsd,
      amountOutUsd,
    );
    const priceImpactBps =
      providerImpactBps !== null && marketImpactBps !== null
        ? Math.max(providerImpactBps, marketImpactBps)
        : (providerImpactBps ?? marketImpactBps ?? usdToPriceImpactBps(amountInUsd, amountOutUsd));

    if (priceImpactBps === null) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Provider did not return enough data to validate price impact',
      });
    }

    if (priceImpactBps > limits.maxPriceImpactBps) {
      throw new BadRequestException({
        code: 'SWAP_PRICE_IMPACT_TOO_HIGH',
        message: `Price impact ${(priceImpactBps / 100).toFixed(2)}% exceeds the configured limit`,
      });
    }

    const minOutBase = (BigInt(amountOutBase) * BigInt(10_000 - slippageBps)) / BigInt(10_000);
    const routeIdValue =
      typeof route.routeSummary.routeID === 'string'
        ? route.routeSummary.routeID
        : typeof route.routeSummary.routeId === 'string'
          ? route.routeSummary.routeId
          : null;
    const routeId = routeIdValue ? routeIdValue.slice(0, 200) : null;
    const gasUsd =
      route.gasUsd && /^\d+(?:\.\d+)?$/.test(route.gasUsd) && route.gasUsd.length <= 32
        ? normalizeUsd(route.gasUsd)
        : null;

    const preview: SwapPreview = {
      chain: input.chain,
      tokenIn,
      tokenOut,
      amountIn: fromBaseUnits(amountInBase, tokenIn.decimals),
      amountOut: fromBaseUnits(amountOutBase, tokenOut.decimals),
      minOut: fromBaseUnits(minOutBase.toString(), tokenOut.decimals),
      slippageBps,
      priceImpactBps,
      amountInUsd,
      amountOutUsd,
      gasUsd,
      routeId,
      fetchedAt: new Date().toISOString(),
    };

    if (this.previewCache.size >= 100) {
      const oldest = this.previewCache.keys().next().value;
      if (oldest) this.previewCache.delete(oldest);
    }
    this.previewCache.set(cacheKey, {
      expiresAt: Date.now() + PREVIEW_CACHE_TTL_MS,
      value: preview,
    });

    return preview;
  }
}
