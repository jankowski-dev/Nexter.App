import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, desc, eq, gt, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import {
  indexedTransactions,
  indexedTransfers,
  lots,
  swapEvents,
  swapOrderCloseGroups,
  swapOrders,
  tradeGroups,
  transactions,
  type Database,
  type DbExecutor,
  type SwapOrder,
} from '@nexter/db';
import type {
  SwapBuildRequest,
  SwapBuildResponse,
  SwapChainCode,
  SwapBalancesResponse,
  SwapConfigResponse,
  SwapOrderDetail,
  SwapOrderSummary,
  SwapOrdersQuery,
  SwapOrdersResponse,
  SwapPreview,
  SwapQuoteRequest,
  SwapResolveRequest,
  SwapSubmitRequest,
  SwapToken,
} from '@nexter/contracts';
import type { AuthContext } from '../auth/auth.types';
import { AccountsService } from '../accounting/accounts.service';
import { AssetsService } from '../accounting/assets.service';
import { PricingService } from '../accounting/pricing.service';
import { AuditService } from '../../shared/audit/audit.service';
import { env, executionEnabledForChain } from '../../shared/config/env';
import { DB } from '../../shared/db/db.module';
import { Decimal, decimal } from '../../shared/money/decimal';
import { decodeCursor, encodeCursor, isUuid, makePage } from '../../shared/pagination/cursor';
import { EvmRpcService } from './evm-rpc.service';
import { bufferedGasLimit, largestGasEstimate } from './gas-limit';
import {
  KYBER_SUPPORTED_SELECTORS,
  KyberCalldataError,
  decodeKyberSwapCalldata,
  validateKyberSwapBuild,
  type DecodedKyberSwap,
} from './kyber-calldata';
import { executorAllowlist, routerAllowlist, selectorAllowlist } from './swap-allowlists';
import { assertStepUp, normalizeUsd } from './swap-step-up';
import { matchTokenFlow, type MatchOrder } from './swap-match';
import { SwapTrackingService } from './swap-tracking.service';
import { KyberApiError, KyberSwapClient, type KyberRouteResult } from './kyber-swap.client';
import { SwapProviderCooldown } from './swap-provider-cooldown';
import { TradeIntentService } from '../accounting/trade-intent.service';
import { WatchedAddressesService } from '../reconciliation/watched-addresses.service';
import { SettingsService, type RuntimeSettings } from '../settings/settings.service';
import {
  SWAP_CHAINS,
  getSwapChain,
  getDynamicSwapTokens,
  getSwapToken,
  isCashEquivalentSymbol,
  isNativeToken,
  parseAddressList,
} from './token-registry';

interface SwapMeta {
  ip?: string;
  userAgent?: string;
}

const MAX_CALLDATA_LENGTH = 200_000;

function toBaseUnits(amount: string, decimals: number): string {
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

function fromBaseUnits(value: string, decimals: number): string {
  return new Decimal(value).div(new Decimal(10).pow(decimals)).toFixed(decimals);
}

function fractionToPriceImpactBps(value: string | null): number | null {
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

function usdToPriceImpactBps(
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
function quoteImpactBps(inputUsd: Decimal, outputUsd: Decimal): number | null {
  if (inputUsd.lte(0) || outputUsd.lt(0)) return null;
  const difference = inputUsd.minus(outputUsd);
  if (difference.lte(0)) return 0;
  return Math.min(100_000, difference.div(inputUsd).mul(10_000).toDecimalPlaces(0).toNumber());
}

function normalizeAddress(value: string): string {
  return value.toLowerCase();
}

function tokenFor(address: string, chain: string, symbol: string): SwapToken {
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

const ROUTE_CACHE_TTL_MS = 10_000;
const PREVIEW_CACHE_TTL_MS = 10_000;
const ROUTE_CACHE_MAX_ENTRIES = 100;

@Injectable()
export class SwapService {
  private readonly logger = new Logger(SwapService.name);
  private readonly previewCache = new Map<string, { expiresAt: number; value: SwapPreview }>();
  private readonly routeCache = new Map<string, { expiresAt: number; value: KyberRouteResult }>();
  private readonly routeInFlight = new Map<string, Promise<KyberRouteResult>>();
  private readonly providerCooldown = new SwapProviderCooldown();

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly kyber: KyberSwapClient,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly accounts: AccountsService,
    private readonly assets: AssetsService,
    private readonly pricing: PricingService,
    private readonly intents: TradeIntentService,
    private readonly settings: SettingsService,
    private readonly watched: WatchedAddressesService,
    private readonly tracking: SwapTrackingService,
  ) {}

  /**
   * Resolve the ledger wallet before the swap spends its input balance. The
   * tracker used to scan balances after confirmation, so a buy could fail with
   * SWAP_ACCOUNTING_NO_FUNDED_ACCOUNT because the USDC/BNB input was already
   * spent. A funded wallet found here is frozen onto the order.
   */
  private async marketPriceImpactBps(
    chain: SwapChainCode,
    tokenIn: SwapToken,
    tokenOut: SwapToken,
    amountIn: string,
    amountOut: string,
    amountInUsd: string,
    amountOutUsd: string | null,
  ): Promise<number | null> {
    const [inAsset, outAsset] = await Promise.all([
      this.assets.findForSwapToken(chain, tokenIn),
      this.assets.findForSwapToken(chain, tokenOut),
    ]);
    const assetIds = [inAsset?.id, outAsset?.id].filter((id): id is string => Boolean(id));
    const prices = await this.pricing.latestForAssets(assetIds);
    const inputUsd = decimal(amountInUsd);

    if (!isCashEquivalentSymbol(tokenOut.symbol) && outAsset) {
      const price = prices.get(outAsset.id)?.priceUsd;
      if (price) {
        return quoteImpactBps(inputUsd, decimal(amountOut).mul(price));
      }
    }

    if (!isCashEquivalentSymbol(tokenIn.symbol) && inAsset) {
      const price = prices.get(inAsset.id)?.priceUsd;
      const outputUsd = isCashEquivalentSymbol(tokenOut.symbol)
        ? decimal(amountOut)
        : amountOutUsd
          ? decimal(amountOutUsd)
          : null;
      if (price && outputUsd) {
        return quoteImpactBps(decimal(amountIn).mul(price), outputUsd);
      }
    }

    return null;
  }

  private async fundedWalletForSwap(
    userId: string,
    chain: SwapChainCode,
    tokenIn: SwapToken,
    amountIn: string,
  ): Promise<string | null> {
    const assetIn = await this.assets.ensureForSwapToken(chain, tokenIn, this.db, userId);
    const required = decimal(amountIn);
    if (required.lte(0)) return null;

    const wallets = await this.accounts.walletsForChain(userId, chain);
    for (const wallet of wallets) {
      const balance = await this.accounts.balance(wallet.id, assetIn.id);
      if (decimal(balance).gte(required)) return wallet.id;
    }

    return null;
  }

  private limits(runtime: RuntimeSettings) {
    const maxSlippageBps = Math.min(runtime.swapMaxSlippageBps, env.SWAP_MAX_SLIPPAGE_BPS);
    return {
      maxSlippageBps,
      defaultSlippageBps: Math.min(runtime.swapDefaultSlippageBps, maxSlippageBps),
      maxPriceImpactBps: Math.min(runtime.swapMaxPriceImpactBps, env.SWAP_MAX_PRICE_IMPACT_BPS),
      maxGasUsd: Math.min(runtime.swapMaxGasUsd, Number(env.SWAP_MAX_GAS_USD)),
      quoteTtlSeconds: Math.min(runtime.swapQuoteTtlSeconds, env.SWAP_QUOTE_TTL_SECONDS),
    };
  }

  async config(): Promise<SwapConfigResponse> {
    const runtime = await this.settings.getRuntime();
    const limits = this.limits(runtime);
    const allowlist = parseAddressList(env.SWAP_WALLET_ALLOWLIST);
    const selectors = selectorAllowlist();
    const enabled = env.SWAP_ENABLED && !env.SWAP_KILL_SWITCH;

    return {
      enabled,
      killSwitch: env.SWAP_KILL_SWITCH,
      providerConfigured: this.kyber.configured,
      providerMode: this.kyber.mode,
      walletConnectProjectId: env.WALLETCONNECT_PROJECT_ID ?? null,
      buildEnabled:
        enabled &&
        allowlist.length > 0 &&
        selectors.some((item) => KYBER_SUPPORTED_SELECTORS.includes(item)),
      executionEnabled: env.SWAP_EXECUTION_ENABLED && enabled,
      rpcConfigured: this.rpc.configured,
      walletAllowlistConfigured: allowlist.length > 0,
      chains: SWAP_CHAINS.map((chain) => ({
        ...chain,
        tokens: [
          ...chain.tokens,
          ...getDynamicSwapTokens(chain.code).filter(
            (token) =>
              !chain.tokens.some(
                (existing) => existing.address.toLowerCase() === token.address.toLowerCase(),
              ),
          ),
        ],
        rpcConfigured: this.rpc.configuredFor(chain.code),
        executionEnabled: Boolean(executionEnabledForChain(chain.code) && enabled),
      })),
      quoteTtlSeconds: limits.quoteTtlSeconds,
      maxPriceImpactBps: limits.maxPriceImpactBps,
      stepUpThresholdUsd: decimal(env.SWAP_STEP_UP_THRESHOLD_USD).toFixed(2),
      defaultSlippageBps: limits.defaultSlippageBps,
      maxSlippageBps: limits.maxSlippageBps,
    };
  }

  async balances(chain: string, wallet: string): Promise<SwapBalancesResponse> {
    const chainConfig = getSwapChain(chain);
    if (!chainConfig) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Unknown chain' });
    }

    const stablecoins = chainConfig.tokens.filter(
      (token) => token.symbol === 'USDC' || token.symbol === 'USDT',
    );
    const balances = await Promise.all(
      stablecoins.map(async (token) => {
        let raw: string | null = null;
        try {
          raw = token.native
            ? await this.rpc.getNativeBalance(chain, wallet)
            : await this.rpc.getErc20Balance(chain, token.address, wallet);
        } catch {
          raw = null;
        }

        return {
          symbol: token.symbol,
          address: token.address,
          decimals: token.decimals,
          balance: raw === null ? null : fromBaseUnits(raw, token.decimals),
        };
      }),
    );

    return { chain: chainConfig.code, wallet: wallet.toLowerCase(), balances };
  }

  private routeCacheKey(input: {
    chain: string;
    tokenIn: string;
    tokenOut: string;
    amountInBase: string;
    slippageBps: number;
    walletAddress?: string;
  }): string {
    return [
      input.chain,
      input.tokenIn.toLowerCase(),
      input.tokenOut.toLowerCase(),
      input.amountInBase,
      input.slippageBps,
      (input.walletAddress ?? '').toLowerCase(),
    ].join('|');
  }

  private takeCachedRoute(key: string): KyberRouteResult | null {
    const cached = this.routeCache.get(key);
    if (!cached) return null;
    this.routeCache.delete(key);
    return cached.expiresAt > Date.now() ? cached.value : null;
  }

  private async getRouteWithCache(
    key: string,
    load: () => Promise<KyberRouteResult>,
  ): Promise<KyberRouteResult> {
    const cached = this.routeCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const pending = this.routeInFlight.get(key);
    if (pending) return pending;

    const promise = load()
      .then((route) => {
        if (this.routeCache.size >= ROUTE_CACHE_MAX_ENTRIES) {
          const oldest = this.routeCache.keys().next().value;
          if (oldest) this.routeCache.delete(oldest);
        }
        this.routeCache.set(key, {
          expiresAt: Date.now() + ROUTE_CACHE_TTL_MS,
          value: route,
        });
        return route;
      })
      .finally(() => {
        this.routeInFlight.delete(key);
      });

    this.routeInFlight.set(key, promise);
    return promise;
  }

  async preview(input: SwapQuoteRequest): Promise<SwapPreview> {
    this.assertEnabled();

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

    this.assertWallet(input.walletAddress);

    const runtime = await this.settings.getRuntime();
    const limits = this.limits(runtime);
    const slippageBps = input.slippageBps ?? limits.defaultSlippageBps;
    if (slippageBps > limits.maxSlippageBps) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `slippageBps must be at most ${limits.maxSlippageBps}`,
      });
    }

    const amountInBase = toBaseUnits(input.amountIn, tokenIn.decimals);
    const cacheKey = this.routeCacheKey({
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
      this.assertProviderCooldown();
      route = await this.getRouteWithCache(cacheKey, () =>
        this.kyber.getRoutes({
          chain: input.chain,
          tokenIn: tokenIn.address,
          tokenOut: tokenOut.address,
          amountInBase,
          walletAddress: input.walletAddress,
          slippageBps,
        }),
      );
      this.clearProviderCooldown();
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.noteProviderError(error);
      throw this.providerError(error, 'SWAP_QUOTE_FAILED');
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
    const marketImpactBps = await this.marketPriceImpactBps(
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

  async quote(userId: string, input: SwapQuoteRequest, meta: SwapMeta): Promise<SwapOrderDetail> {
    this.assertEnabled();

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

    this.assertWallet(input.walletAddress);

    let accountId: string | null = input.accountId ?? null;
    if (accountId) {
      await this.accounts.requireWalletForChain(userId, accountId, input.chain);
    } else {
      accountId = await this.fundedWalletForSwap(userId, input.chain, tokenIn, input.amountIn);
    }

    const runtime = await this.settings.getRuntime();
    const limits = this.limits(runtime);
    const slippageBps = input.slippageBps ?? limits.defaultSlippageBps;
    if (slippageBps > limits.maxSlippageBps) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `slippageBps must be at most ${limits.maxSlippageBps}`,
      });
    }

    const amountInBase = toBaseUnits(input.amountIn, tokenIn.decimals);

    if (input.closeGroupIds) {
      await this.validateCloseGroups(
        userId,
        input.chain,
        tokenIn,
        tokenOut,
        input.closeGroupIds,
        input.amountIn,
        { supersede: meta },
      );
    }

    const cacheKey = this.routeCacheKey({
      chain: input.chain,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      amountInBase,
      slippageBps,
      walletAddress: input.walletAddress,
    });
    let route = this.takeCachedRoute(cacheKey);

    if (!route) {
      this.assertProviderCooldown();
      try {
        route = await this.kyber.getRoutes({
          chain: input.chain,
          tokenIn: tokenIn.address,
          tokenOut: tokenOut.address,
          amountInBase,
          walletAddress: input.walletAddress,
          slippageBps,
        });
        this.clearProviderCooldown();
      } catch (error) {
        this.noteProviderError(error);
        throw this.providerError(error, 'SWAP_QUOTE_FAILED');
      }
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
    const marketImpactBps = await this.marketPriceImpactBps(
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

    const warnings: string[] = [];

    const minOutBase = (BigInt(amountOutBase) * BigInt(10_000 - slippageBps)) / BigInt(10_000);
    const quoteExpiresAt = new Date(Date.now() + limits.quoteTtlSeconds * 1000);
    const routeIdValue =
      typeof route.routeSummary.routeID === 'string'
        ? route.routeSummary.routeID
        : typeof route.routeSummary.routeId === 'string'
          ? route.routeSummary.routeId
          : null;
    const routeId = routeIdValue ? routeIdValue.slice(0, 200) : null;
    const gasUsd =
      route.gasUsd && /^\d+(?:\.\d+)?$/.test(route.gasUsd) && route.gasUsd.length <= 32
        ? route.gasUsd
        : null;

    if (!gasUsd) {
      throw new BadRequestException({
        code: 'SWAP_GAS_MISSING',
        message: 'Provider did not return a gas cost',
      });
    }

    if (decimal(gasUsd).gt(decimal(String(limits.maxGasUsd)))) {
      throw new BadRequestException({
        code: 'SWAP_GAS_TOO_HIGH',
        message: 'Quoted gas cost exceeds the configured cap',
      });
    }

    const order = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(swapOrders)
        .values({
          userId,
          accountId,
          chain: input.chain,
          walletAddress: input.walletAddress ? normalizeAddress(input.walletAddress) : null,
          tokenIn: normalizeAddress(tokenIn.address),
          tokenOut: normalizeAddress(tokenOut.address),
          tokenInSymbol: tokenIn.symbol,
          tokenOutSymbol: tokenOut.symbol,
          amountIn: input.amountIn,
          amountInUsd,
          amountOut: fromBaseUnits(amountOutBase, tokenOut.decimals),
          minOut: fromBaseUnits(minOutBase.toString(), tokenOut.decimals),
          slippageBps,
          priceImpactBps,
          stopLossPct:
            input.stopLossPct === null || input.stopLossPct === undefined
              ? null
              : String(input.stopLossPct),
          takeProfitPct:
            input.takeProfitPct === null || input.takeProfitPct === undefined
              ? null
              : String(input.takeProfitPct),
          routeId,
          routeSummary: route.routeSummary,
          routerAddress: normalizeAddress(route.routerAddress),
          gasUsd,
          status: 'QUOTED',
          quoteExpiresAt,
        })
        .returning();

      if (!created) throw new Error('Failed to create swap quote');

      if (input.closeGroupIds) {
        const closeGroups = await this.validateCloseGroups(
          userId,
          input.chain,
          tokenIn,
          tokenOut,
          input.closeGroupIds,
          input.amountIn,
          { executor: tx },
        );

        // A multi-order close consumes the selected groups in FIFO order. For a
        // single group keep the quoted amount so a partial close stays valid;
        // for several groups pin each group's full remaining amount, because
        // the bulk flow always sells everything that was selected.
        await tx.insert(swapOrderCloseGroups).values(
          closeGroups.rows.map((row) => ({
            orderId: created.id,
            tradeGroupId: row.id,
            assetId: closeGroups.assetId,
            expectedAmount: closeGroups.rows.length === 1 ? input.amountIn : row.remaining,
          })),
        );
      }

      await tx.insert(swapEvents).values({
        orderId: created.id,
        type: 'quote_created',
        payload: {
          quoteExpiresAt: quoteExpiresAt.toISOString(),
          priceImpactBps,
          warnings,
          closeGroupIds: input.closeGroupIds ?? [],
        },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.quote_created',
          entityType: 'swap_order',
          entityId: created.id,
          after: {
            chain: input.chain,
            tokenIn: tokenIn.symbol,
            tokenOut: tokenOut.symbol,
            amountIn: input.amountIn,
            amountOut: created.amountOut,
            closeGroupIds: input.closeGroupIds ?? [],
            status: 'QUOTED',
            ...this.intentAudit(created.id),
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return created;
    });

    return this.detail(userId, order.id, warnings);
  }

  async build(
    auth: AuthContext,
    input: SwapBuildRequest,
    meta: SwapMeta,
  ): Promise<SwapBuildResponse> {
    const userId = auth.user.id;
    this.assertEnabled();
    this.assertWallet(input.walletAddress, true);

    const order = await this.requireOrder(userId, input.orderId);
    await this.expireIfNeeded(order);

    if (order.status !== 'QUOTED') {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    await this.assertCloseGroupsUnchanged(order);

    assertStepUp(auth, order);

    const selectors = selectorAllowlist();
    if (selectors.length === 0) {
      throw new ServiceUnavailableException({
        code: 'SWAP_SELECTOR_NOT_CONFIGURED',
        message: 'Swap calldata selector allowlist is not configured',
      });
    }

    const wallet = normalizeAddress(input.walletAddress);
    const builtBlockNumber = await this.rpc.getBlockNumber(order.chain);

    if (builtBlockNumber === null) {
      await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    await this.watched.ensure(userId, order.chain, wallet, 'KyberSwap wallet');
    const deadline = Math.floor(Date.now() / 1000) + env.SWAP_BUILD_DEADLINE_SECONDS;

    let built;

    const buildInput = {
      chain: order.chain,
      routeSummary: order.routeSummary as Record<string, unknown>,
      sender: wallet,
      recipient: wallet,
      slippageBps: order.slippageBps,
      deadline,
    };

    this.assertProviderCooldown();
    try {
      built = await this.kyber.buildRoute(buildInput);
      this.clearProviderCooldown();
    } catch (error) {
      this.noteProviderError(error);
      await this.recordBuildFailure(order, 'SWAP_PROVIDER_ERROR', meta);
      throw this.providerError(error, 'SWAP_BUILD_FAILED');
    }

    // Kyber occasionally returns calldata with a different (or zero) recipient.
    // Keep the fail-closed check, but ask for one fresh build before rejecting it.
    const recipient = await this.decodeRecipient(built.data);
    if (recipient && recipient !== wallet) {
      this.logger.warn(
        `Swap ${order.id} recipient mismatch: calldata=${recipient} expected=${wallet}; retrying build once`,
      );
      try {
        const retryBuilt = await this.kyber.buildRoute(buildInput);
        const retryRecipient = await this.decodeRecipient(retryBuilt.data);
        if (retryRecipient === wallet) {
          built = retryBuilt;
          this.logger.warn(`Swap ${order.id} recipient mismatch retry succeeded`);
        } else {
          this.logger.warn(
            `Swap ${order.id} recipient mismatch after retry: calldata=${retryRecipient ?? 'undecodable'} expected=${wallet}`,
          );
        }
      } catch (error) {
        this.logger.warn(
          `Swap ${order.id} recipient mismatch retry failed: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }
    }

    const validation: SwapBuildResponse['validation'] = [];
    const fail = async (check: string, code: string, detail: string): Promise<never> => {
      validation.push({ check, passed: false, detail });
      await this.recordBuildFailure(order, code, meta);
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: `${check}: ${detail}`,
        details: { reason: code },
      });
    };
    const pass = (check: string, detail: string | null = null) =>
      validation.push({ check, passed: true, detail });

    if (!routerAllowlist(order.chain).includes(normalizeAddress(built.routerAddress))) {
      await fail('router', 'SWAP_ROUTER_NOT_ALLOWED', 'Router is not in the allowlist');
    }
    pass('router');

    if (!/^0x[0-9a-fA-F]*$/.test(built.data) || built.data.length < 10) {
      await fail('calldata', 'SWAP_CALLDATA_INVALID', 'Calldata is not valid hex');
    }
    if (built.data.length > MAX_CALLDATA_LENGTH) {
      await fail('calldata-length', 'SWAP_CALLDATA_TOO_LARGE', 'Calldata is too large');
    }
    if (!selectors.includes(built.data.slice(0, 10).toLowerCase())) {
      await fail(
        'selector',
        'SWAP_SELECTOR_NOT_ALLOWED',
        'Calldata selector is not in the allowlist',
      );
    }
    pass('calldata');

    const routeSummary = order.routeSummary as Record<string, unknown>;
    const quotedAmountIn = typeof routeSummary.amountIn === 'string' ? routeSummary.amountIn : null;

    if (!quotedAmountIn || !/^\d+$/.test(quotedAmountIn)) {
      await this.recordBuildFailure(order, 'SWAP_AMOUNT_INVALID', meta);
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored route is missing a valid amountIn',
        details: { reason: 'SWAP_AMOUNT_INVALID' },
      });
    }
    if (built.amountIn !== quotedAmountIn) {
      await fail('amountIn', 'SWAP_AMOUNT_MISMATCH', 'Built amountIn does not match the quote');
    }
    pass('amountIn');

    if (!/^\d+$/.test(built.amountOut) || built.amountOut.length > 36) {
      await fail('amountOut', 'SWAP_AMOUNT_INVALID', 'Built amountOut is not a bounded integer');
    }
    if (!/^\d+$/.test(built.transactionValue) || built.transactionValue.length > 78) {
      await fail(
        'transactionValue',
        'SWAP_TX_VALUE_INVALID',
        'Transaction value is not a bounded integer',
      );
    }

    const tokenOut = getSwapToken(order.chain, order.tokenOut);
    const tokenIn = getSwapToken(order.chain, order.tokenIn);

    if (!tokenOut || !tokenIn) {
      await this.recordBuildFailure(order, 'SWAP_TOKEN_NOT_ALLOWED', meta);
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored token is not in the current registry',
        details: { reason: 'SWAP_TOKEN_NOT_ALLOWED' },
      });
    }

    const minOutBase = toBaseUnits(order.minOut, tokenOut.decimals);
    if (BigInt(built.amountOut) < BigInt(minOutBase)) {
      await fail('minOut', 'SWAP_MIN_OUT', 'Built output is below the quoted minimum');
    }
    pass('minOut');

    const expectedValue = tokenIn.native ? quotedAmountIn : '0';
    if (BigInt(built.transactionValue) !== BigInt(expectedValue)) {
      await fail(
        'transactionValue',
        'SWAP_TX_VALUE_MISMATCH',
        'Transaction value does not match the expected native amount',
      );
    }
    pass('transactionValue');

    const decoded = await (async (): Promise<DecodedKyberSwap> => {
      try {
        return await decodeKyberSwapCalldata(built.data);
      } catch (error) {
        const code = error instanceof KyberCalldataError ? error.code : 'SWAP_CALLDATA_INVALID';
        return await fail(
          'calldata-decode',
          code,
          'Calldata could not be decoded against the Kyber router ABI',
        );
      }
    })();
    pass('calldata-decode');

    const calldataValidation = validateKyberSwapBuild(decoded, {
      wallet,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      nativeIn: tokenIn.native,
      amountInBase: quotedAmountIn,
      minOutBase: minOutBase.toString(),
      quotedAmountOut: built.amountOut,
      routerAddress: built.routerAddress,
      executorAllowlist: executorAllowlist(order.chain),
      deadline,
    });

    for (const item of calldataValidation.issues) {
      if (item.code === 'SWAP_MIN_OUT_MISMATCH') {
        this.logger.warn(
          `Swap ${order.id} minOut mismatch: calldata=${decoded.minReturnAmount} orderMin=${minOutBase.toString()} builtOut=${built.amountOut}`,
        );
      }
      await fail(item.check, item.code, item.detail);
    }

    for (const check of calldataValidation.passedChecks) {
      pass(check);
    }

    pass(
      'calldata.deadline',
      calldataValidation.deadlineSource === 'server' ? 'server-enforced (nested route)' : null,
    );

    let balance: string | null;

    try {
      balance = tokenIn.native
        ? await this.rpc.getNativeBalance(order.chain, wallet)
        : await this.rpc.getErc20Balance(order.chain, tokenIn.address, wallet);
    } catch {
      await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (balance === null) {
      await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (BigInt(balance) < BigInt(quotedAmountIn)) {
      await this.recordBuildFailure(order, 'SWAP_INSUFFICIENT_BALANCE', meta);
      throw new BadRequestException({
        code: 'SWAP_INSUFFICIENT_BALANCE',
        message: 'Wallet balance is below the input amount',
      });
    }
    pass('balance');

    let allowance: string | null = null;
    let approvalRequired = false;

    if (!tokenIn.native) {
      try {
        allowance = await this.rpc.getErc20Allowance(
          order.chain,
          tokenIn.address,
          wallet,
          built.routerAddress,
        );
      } catch {
        await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (allowance === null) {
        await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      approvalRequired = BigInt(allowance) < BigInt(quotedAmountIn);

      if (approvalRequired) {
        validation.push({ check: 'allowance', passed: false, detail: 'approval required' });
        validation.push({
          check: 'simulation',
          passed: false,
          detail: 'skipped until approval',
        });
      } else {
        pass('allowance');
      }
    } else {
      pass('allowance', 'native input');
    }

    let simulation: Awaited<ReturnType<EvmRpcService['simulate']>> | null = null;

    if (!approvalRequired) {
      try {
        simulation = await this.rpc.simulate({
          chain: order.chain,
          from: wallet,
          to: built.routerAddress,
          data: built.data,
          value: built.transactionValue,
        });
      } catch {
        await this.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (!simulation.success) {
        await this.recordBuildFailure(order, 'SWAP_SIMULATION_FAILED', meta);
        throw new BadRequestException({
          code: 'SWAP_SIMULATION_FAILED',
          message: 'Swap simulation failed',
          details: { revertReason: simulation.revertReason },
        });
      }

      validation.push({ check: 'simulation', passed: true, detail: null });
    }

    // Kyber's `gas` can be below the RPC estimate; use the larger value plus a
    // buffer so the nested router call cannot fail under EIP-150 gas forwarding.
    const rawGasEstimate = largestGasEstimate([built.gas, simulation?.gasEstimate]);
    const gasEstimate = bufferedGasLimit([built.gas, simulation?.gasEstimate]);
    if (gasEstimate && (!/^\d+$/.test(gasEstimate) || gasEstimate.length > 24)) {
      await fail('gas', 'SWAP_GAS_INVALID', 'Gas estimate is not a bounded integer');
    }

    if (gasEstimate) {
      try {
        await this.assertGasBalance({
          chain: order.chain,
          wallet,
          tokenInNative: tokenIn.native,
          amountInBase: quotedAmountIn,
          gasEstimate,
        });
      } catch (error) {
        await this.recordBuildFailure(
          order,
          error instanceof BadRequestException
            ? 'SWAP_INSUFFICIENT_GAS_BALANCE'
            : 'SWAP_RPC_UNAVAILABLE',
          meta,
        );
        throw error;
      }
      pass('gasBalance');
    } else {
      validation.push({
        check: 'gasBalance',
        passed: false,
        detail: 'not checked: no gas estimate',
      });
    }

    const providerGasUsd =
      built.gasUsd &&
      /^\d+(?:\.\d+)?$/.test(built.gasUsd) &&
      built.gasUsd.length <= 32 &&
      decimal(built.gasUsd).gt(0)
        ? built.gasUsd
        : null;
    let gasUsd = providerGasUsd ?? order.gasUsd;

    if (!gasUsd) {
      await fail('gas', 'SWAP_GAS_MISSING', 'Provider did not return a gas cost');
    }

    // `gasUsd` was quoted for the raw estimate; keep the same per-gas price now
    // that the stored `gasEstimate` is the buffered transaction limit. This
    // preserves the tracker's `gasUsd * gasUsed / gasEstimate` network fee.
    if (gasEstimate !== null && rawGasEstimate !== null && rawGasEstimate !== gasEstimate) {
      gasUsd = decimal(gasUsd!).mul(gasEstimate).div(rawGasEstimate).toFixed(8);
    }

    const gasRuntime = await this.settings.getRuntime();
    const gasLimits = this.limits(gasRuntime);
    if (decimal(gasUsd!).gt(decimal(String(gasLimits.maxGasUsd)))) {
      await fail('gas', 'SWAP_GAS_TOO_HIGH', 'Gas cost exceeds the configured cap');
    }

    if (order.quoteExpiresAt.getTime() <= Date.now()) {
      await this.expireIfNeeded(order);
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap quote expired during build',
      });
    }

    const builtStatus = approvalRequired ? 'APPROVAL_REQUIRED' : 'BUILT';

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({
          walletAddress: wallet,
          routerAddress: normalizeAddress(built.routerAddress),
          calldata: built.data,
          transactionValue: built.transactionValue,
          builtAmountOut: built.amountOut,
          gasEstimate,
          gasUsd,
          deadline,
          status: builtStatus,
          errors: [],
          builtAt: new Date(),
          builtBlockNumber,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            eq(swapOrders.status, 'QUOTED'),
            gt(swapOrders.quoteExpiresAt, new Date()),
          ),
        )
        .returning();

      if (!row) {
        throw new ConflictException({
          code: 'SWAP_STATE_INVALID',
          message: 'Swap order is no longer buildable',
        });
      }

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'built',
        payload: {
          routerAddress: row.routerAddress,
          gasEstimate: row.gasEstimate,
          deadline: row.deadline,
          approvalRequired,
          allowance,
          calldata: {
            functionName: decoded.functionName,
            executor: decoded.callTarget,
            recipient: decoded.dstReceiver,
            minReturnAmount: decoded.minReturnAmount,
            deadlineSource: calldataValidation.deadlineSource,
            embeddedDeadline: decoded.simpleDeadline,
          },
          simulation: simulation
            ? { success: true, gasEstimate: simulation.gasEstimate }
            : { success: false, skipped: true, reason: 'approval_required' },
        },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_built',
          entityType: 'swap_order',
          entityId: order.id,
          after: {
            routerAddress: row.routerAddress,
            gasEstimate: row.gasEstimate,
            status: builtStatus,
            approvalRequired,
            allowance,
            calldataRecipient: decoded.dstReceiver,
            calldataMinOut: decoded.minReturnAmount,
            deadlineSource: calldataValidation.deadlineSource,
            ...this.intentAudit(order.id),
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    return {
      ...(await this.detail(userId, updated.id, [])),
      approvalRequired,
      allowance,
      simulation,
      gasLimit: gasEstimate,
      validation,
    };
  }

  async ready(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapBuildResponse> {
    this.assertEnabled();
    const userId = auth.user.id;
    const order = await this.requireOrder(userId, orderId);

    if (!['APPROVAL_REQUIRED', 'BUILT', 'READY'].includes(order.status)) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    assertStepUp(auth, order);
    this.assertWallet(order.walletAddress ?? undefined, true);
    await this.assertCloseGroupsUnchanged(order);

    if (
      !order.routerAddress ||
      !routerAllowlist(order.chain).includes(order.routerAddress.toLowerCase())
    ) {
      throw new BadRequestException({
        code: 'SWAP_ROUTER_NOT_ALLOWED',
        message: 'Router is not in the allowlist',
      });
    }

    if (!order.deadline || order.deadline <= Math.floor(Date.now() / 1000)) {
      throw new ConflictException({
        code: 'SWAP_DEADLINE_PASSED',
        message: 'Swap deadline has passed',
      });
    }

    if (!order.calldata || order.transactionValue === null) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order has no stored build',
      });
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);
    const routeSummary = order.routeSummary as Record<string, unknown>;
    const amountIn = typeof routeSummary.amountIn === 'string' ? routeSummary.amountIn : null;

    if (!tokenIn || !tokenOut || !amountIn || !/^\d+$/.test(amountIn)) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored swap order is incomplete',
      });
    }

    if (!order.calldata || !order.walletAddress || !order.routerAddress) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order has no stored calldata',
      });
    }

    if (!selectorAllowlist().includes(order.calldata.slice(0, 10).toLowerCase())) {
      throw new BadRequestException({
        code: 'SWAP_SELECTOR_NOT_ALLOWED',
        message: 'Calldata selector is not in the current allowlist',
      });
    }

    let decoded;

    try {
      decoded = await decodeKyberSwapCalldata(order.calldata);
    } catch {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored calldata could not be decoded',
        details: { reason: 'SWAP_CALLDATA_INVALID' },
      });
    }

    const calldataChecks = validateKyberSwapBuild(decoded, {
      wallet: order.walletAddress,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      nativeIn: tokenIn.native,
      amountInBase: amountIn,
      minOutBase: toBaseUnits(order.minOut, tokenOut.decimals).toString(),
      quotedAmountOut:
        order.builtAmountOut ?? toBaseUnits(order.amountOut, tokenOut.decimals).toString(),
      routerAddress: order.routerAddress,
      executorAllowlist: executorAllowlist(order.chain),
      deadline: order.deadline,
    });
    const calldataIssue = calldataChecks.issues[0];

    if (calldataIssue) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: calldataIssue.detail,
        details: { reason: calldataIssue.code },
      });
    }

    if (!order.gasUsd) {
      throw new BadRequestException({
        code: 'SWAP_GAS_MISSING',
        message: 'Stored swap order has no gas cost',
      });
    }

    const readyRuntime = await this.settings.getRuntime();
    const readyLimits = this.limits(readyRuntime);
    if (decimal(order.gasUsd).gt(decimal(String(readyLimits.maxGasUsd)))) {
      throw new BadRequestException({
        code: 'SWAP_GAS_TOO_HIGH',
        message: 'Gas cost exceeds the configured cap',
      });
    }

    const wallet = order.walletAddress as string;

    let balance: string | null;

    try {
      balance = tokenIn.native
        ? await this.rpc.getNativeBalance(order.chain, wallet)
        : await this.rpc.getErc20Balance(order.chain, tokenIn.address, wallet);
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (balance === null) {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (BigInt(balance) < BigInt(amountIn)) {
      throw new BadRequestException({
        code: 'SWAP_INSUFFICIENT_BALANCE',
        message: 'Wallet balance is below the input amount',
      });
    }

    let allowance: string | null = null;

    if (!tokenIn.native) {
      try {
        allowance = await this.rpc.getErc20Allowance(
          order.chain,
          tokenIn.address,
          wallet,
          order.routerAddress,
        );
      } catch {
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (allowance === null) {
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (BigInt(allowance) < BigInt(amountIn)) {
        throw new ConflictException({
          code: 'SWAP_APPROVAL_REQUIRED',
          message: 'Token allowance is still insufficient',
        });
      }
    }

    let simulation: Awaited<ReturnType<EvmRpcService['simulate']>>;

    try {
      simulation = await this.rpc.simulate({
        chain: order.chain,
        from: wallet,
        to: order.routerAddress,
        data: order.calldata,
        value: order.transactionValue,
      });
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (!simulation.success) {
      throw new BadRequestException({
        code: 'SWAP_SIMULATION_FAILED',
        message: 'Swap simulation failed',
        details: { revertReason: simulation.revertReason },
      });
    }

    const readyGasLimit = bufferedGasLimit([order.gasEstimate, simulation.gasEstimate]);

    if (!readyGasLimit) {
      throw new BadRequestException({
        code: 'SWAP_GAS_MISSING',
        message: 'Gas estimate is missing',
      });
    }

    await this.assertGasBalance({
      chain: order.chain,
      wallet,
      tokenInNative: tokenIn.native,
      amountInBase: amountIn,
      gasEstimate: readyGasLimit,
    });

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, ['APPROVAL_REQUIRED', 'BUILT', 'READY']),
            gt(swapOrders.deadline, Math.floor(Date.now() / 1000)),
          ),
        )
        .returning();

      if (!row) return null;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'ready',
        payload: {
          allowance,
          gasLimit: readyGasLimit,
          simulation: { success: true, gasEstimate: simulation.gasEstimate },
        },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_ready',
          entityType: 'swap_order',
          entityId: order.id,
          after: { status: 'READY', allowance, ...this.intentAudit(order.id) },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    if (!updated) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order is no longer ready',
      });
    }

    return {
      ...(await this.detail(userId, updated.id, [])),
      approvalRequired: false,
      allowance,
      simulation,
      gasLimit: readyGasLimit,
      validation: [
        { check: 'balance', passed: true, detail: null },
        { check: 'allowance', passed: true, detail: null },
        { check: 'simulation', passed: true, detail: null },
      ],
    };
  }

  async signing(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    this.assertEnabled();
    const userId = auth.user.id;
    const order = await this.requireOrder(userId, orderId);
    this.assertExecutionEnabled(order.chain);

    if (!this.rpc.configuredFor(order.chain)) {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is not configured for this chain',
      });
    }

    try {
      await this.rpc.ensureChain(order.chain);
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable for this chain',
      });
    }

    if (order.status !== 'READY') {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    assertStepUp(auth, order);
    this.assertWallet(order.walletAddress ?? undefined, true);
    await this.assertCloseGroupsUnchanged(order);

    if (
      !order.routerAddress ||
      !routerAllowlist(order.chain).includes(order.routerAddress.toLowerCase())
    ) {
      throw new BadRequestException({
        code: 'SWAP_ROUTER_NOT_ALLOWED',
        message: 'Router is not in the allowlist',
      });
    }

    if (!order.deadline || order.deadline <= Math.floor(Date.now() / 1000)) {
      throw new ConflictException({
        code: 'SWAP_DEADLINE_PASSED',
        message: 'Swap deadline has passed',
      });
    }

    await this.assertCalldataAllowlisted(order);

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'AWAITING_SIGNATURE', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            eq(swapOrders.status, 'READY'),
            gt(swapOrders.deadline, Math.floor(Date.now() / 1000)),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return null;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'signing',
        payload: { walletAddress: order.walletAddress },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_signing',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status: 'AWAITING_SIGNATURE', ...this.intentAudit(order.id) },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    if (!updated) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order is already being signed or no longer ready',
      });
    }

    return this.detail(userId, orderId, []);
  }

  async cancelSigning(
    auth: AuthContext,
    orderId: string,
    meta: SwapMeta,
  ): Promise<SwapOrderDetail> {
    const userId = auth.user.id;
    const order = await this.requireOrder(userId, orderId);

    if (order.status !== 'AWAITING_SIGNATURE') {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            eq(swapOrders.status, 'AWAITING_SIGNATURE'),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return null;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'signing_cancelled',
        payload: {},
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_signing_cancelled',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: 'AWAITING_SIGNATURE' },
          after: { status: 'READY', ...this.intentAudit(order.id) },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    if (!updated) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order is no longer awaiting signature',
      });
    }

    return this.detail(userId, orderId, []);
  }

  async submit(
    auth: AuthContext,
    orderId: string,
    input: SwapSubmitRequest,
    meta: SwapMeta,
  ): Promise<SwapOrderDetail> {
    // Attaching a hash for an already-signed transaction is a recovery action,
    // not a new execution: keep it available during a kill switch/execution disable.
    const userId = auth.user.id;
    const order = await this.requireOrder(userId, orderId);

    if (!['BUILT', 'READY', 'AWAITING_SIGNATURE', 'EXPIRED', 'CANCELLED'].includes(order.status)) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    if (['EXPIRED', 'CANCELLED'].includes(order.status) && !order.calldata) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `${order.status === 'CANCELLED' ? 'Cancelled' : 'Expired'} order has no signed build`,
      });
    }

    const txHash = input.txHash.toLowerCase();

    try {
      await this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(swapOrders)
          .set({
            status: 'SUBMITTED',
            txHash,
            submittedAt: new Date(),
            updatedAt: new Date(),
            ...(order.status === 'CANCELLED' ? { cancelledAt: null } : {}),
          })
          .where(
            and(
              eq(swapOrders.id, orderId),
              eq(swapOrders.userId, userId),
              inArray(swapOrders.status, [
                'BUILT',
                'READY',
                'AWAITING_SIGNATURE',
                'EXPIRED',
                'CANCELLED',
              ]),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!row) {
          throw new ConflictException({
            code: 'SWAP_STATE_INVALID',
            message: 'Swap order is no longer submittable',
          });
        }

        await tx.insert(swapEvents).values({
          orderId,
          type: 'submitted',
          payload: { txHash },
        });

        await this.audit.log(
          {
            userId,
            action: 'swap.order_submitted',
            entityType: 'swap_order',
            entityId: orderId,
            before: { status: order.status },
            after: { status: 'SUBMITTED', txHash, ...this.intentAudit(orderId) },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
    } catch (error) {
      const candidate =
        typeof error === 'object' && error !== null
          ? (error as { code?: string; cause?: { code?: string } })
          : null;

      if (candidate?.code === '23505' || candidate?.cause?.code === '23505') {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Transaction hash is already attached to another swap',
        });
      }
      throw error;
    }

    return this.detail(userId, orderId, []);
  }

  async cancel(userId: string, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    const order = await this.requireOrder(userId, orderId);

    if (!['QUOTED', 'BUILT', 'APPROVAL_REQUIRED', 'READY'].includes(order.status)) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    await this.db.transaction(async (tx) => {
      const [cancelled] = await tx
        .update(swapOrders)
        .set({ status: 'CANCELLED', cancelledAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, orderId),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, ['QUOTED', 'BUILT', 'APPROVAL_REQUIRED', 'READY']),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!cancelled) {
        throw new ConflictException({
          code: 'SWAP_STATE_INVALID',
          message: 'Swap order is no longer cancellable',
        });
      }

      await tx.insert(swapEvents).values({
        orderId,
        type: 'cancelled',
        payload: { previousStatus: order.status },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_cancelled',
          entityType: 'swap_order',
          entityId: orderId,
          before: { status: order.status },
          after: { status: 'CANCELLED' },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });

    return this.detail(userId, orderId, []);
  }

  async list(userId: string, query: SwapOrdersQuery): Promise<SwapOrdersResponse> {
    const conditions = [eq(swapOrders.userId, userId)];

    if (query.status) conditions.push(eq(swapOrders.status, query.status));
    if (query.reconciliationState) {
      conditions.push(eq(swapOrders.reconciliationState, query.reconciliationState));
    }
    conditions.push(
      or(ne(swapOrders.status, 'QUOTED'), gt(swapOrders.quoteExpiresAt, new Date()))!,
    );
    if (query.cursor) {
      const cursor = decodeCursor<{ createdAt: string; id: string }>(query.cursor);

      if (
        typeof cursor.createdAt !== 'string' ||
        !isUuid(cursor.id) ||
        Number.isNaN(new Date(cursor.createdAt).getTime())
      ) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Invalid pagination cursor',
        });
      }

      const cursorDate = new Date(cursor.createdAt);
      conditions.push(
        or(
          lt(swapOrders.createdAt, cursorDate),
          and(eq(swapOrders.createdAt, cursorDate), lt(swapOrders.id, cursor.id)),
        )!,
      );
    }

    const rows = await this.db
      .select()
      .from(swapOrders)
      .where(and(...conditions))
      .orderBy(desc(swapOrders.createdAt), desc(swapOrders.id))
      .limit(query.limit + 1);
    const page = makePage(rows, query.limit, (row) =>
      encodeCursor({ createdAt: row.createdAt.toISOString(), id: row.id }),
    );

    return {
      data: page.data.map((row) => this.summary(row)),
      page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
    };
  }

  async resolve(
    auth: AuthContext,
    orderId: string,
    input: SwapResolveRequest,
    meta: SwapMeta,
  ): Promise<void> {
    const order = await this.requireOrder(auth.user.id, orderId);

    if (order.reconciliationState !== 'ACTION_REQUIRED') {
      throw new ConflictException({
        code: 'SWAP_RESOLVE_STATE_INVALID',
        message: 'Swap order is not awaiting review',
      });
    }

    if (input.action === 'reject') {
      await this.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`accounting:${auth.user.id}`})::bigint)`,
        );
        const [updated] = await tx
          .update(swapOrders)
          .set({
            status: 'FAILED',
            reconciliationState: 'FAILED',
            reconciliationError: 'rejected_by_owner',
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(swapOrders.id, order.id),
              eq(swapOrders.userId, auth.user.id),
              isNull(swapOrders.accountingTransactionId),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!updated) {
          throw new ConflictException({
            code: 'SWAP_RESOLVE_ACCOUNTED',
            message: 'Swap is already accounted and cannot be rejected',
          });
        }

        await tx.insert(swapEvents).values({
          orderId: order.id,
          type: 'reconciliation_resolved',
          payload: { action: 'reject', reason: 'rejected_by_owner' },
        });

        await this.audit.log(
          {
            userId: auth.user.id,
            action: 'swap.order_resolved',
            entityType: 'swap_order',
            entityId: order.id,
            before: { reconciliationState: order.reconciliationState },
            after: { reconciliationState: 'FAILED', action: 'reject' },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
      return;
    }

    if (input.action === 'manual') {
      const [manual] = await this.db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, input.transactionId), eq(transactions.userId, auth.user.id)))
        .limit(1);

      if (!manual) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Transaction not found' });
      }

      await this.db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`accounting:${auth.user.id}`})::bigint)`,
        );
        const [updated] = await tx
          .update(swapOrders)
          .set({
            status: 'CONFIRMED',
            accountingTransactionId: manual.id,
            manualTransactionId: manual.id,
            manuallySettledAt: new Date(),
            tradeGroupId: manual.tradeGroupId,
            reconciliationState: 'MANUALLY_SETTLED',
            reconciliationError: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(swapOrders.id, order.id),
              eq(swapOrders.userId, auth.user.id),
              isNull(swapOrders.accountingTransactionId),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!updated) {
          throw new ConflictException({
            code: 'SWAP_RESOLVE_ACCOUNTED',
            message: 'Swap is already accounted and cannot be linked manually',
          });
        }

        await tx.insert(swapEvents).values({
          orderId: order.id,
          type: 'reconciliation_resolved',
          payload: { action: 'manual', transactionId: manual.id },
        });

        await this.audit.log(
          {
            userId: auth.user.id,
            action: 'swap.order_resolved',
            entityType: 'swap_order',
            entityId: order.id,
            before: { reconciliationState: order.reconciliationState },
            after: { reconciliationState: 'MANUALLY_SETTLED', transactionId: manual.id },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
      return;
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);

    if (!tokenIn || !tokenOut || !order.walletAddress) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_INVALID',
        message: 'Order data missing',
      });
    }

    if (tokenOut.native) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_UNSUPPORTED',
        message: 'Native-output review is not available; use manual settlement',
      });
    }

    const [indexedTx] = await this.db
      .select()
      .from(indexedTransactions)
      .where(
        and(
          eq(indexedTransactions.chain, order.chain),
          eq(indexedTransactions.txHash, input.txHash.toLowerCase()),
        ),
      )
      .limit(1);

    if (!indexedTx) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_TX_NOT_INDEXED',
        message: 'Candidate transaction is not indexed yet',
      });
    }

    const routers = new Set(routerAllowlist(order.chain).map((item) => item.toLowerCase()));

    if (!indexedTx.toAddress || !routers.has(indexedTx.toAddress.toLowerCase())) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_UNKNOWN_ROUTER',
        message: 'Candidate transaction is not from an allowed router',
      });
    }

    const transfers = await this.db
      .select()
      .from(indexedTransfers)
      .where(eq(indexedTransfers.txHash, input.txHash.toLowerCase()));

    const matchOrder: MatchOrder = {
      id: order.id,
      chain: order.chain,
      walletAddress: order.walletAddress,
      tokenInAddress: tokenIn.address,
      tokenOutAddress: tokenOut.address,
      tokenInDecimals: tokenIn.decimals,
      tokenOutDecimals: tokenOut.decimals,
      amountIn: order.amountIn,
      minOut: order.minOut,
      builtAt: order.builtAt ?? order.createdAt,
      deadline: order.deadline,
    };
    const evidence = matchTokenFlow(matchOrder, transfers, {
      txHash: indexedTx.txHash,
      fromAddress: indexedTx.fromAddress,
      toAddress: indexedTx.toAddress,
      blockNumber: indexedTx.blockNumber,
      value: indexedTx.value,
    });

    if (!evidence) {
      throw new BadRequestException({
        code: 'SWAP_RESOLVE_MISMATCH',
        message: 'Candidate transaction does not match the order flow',
      });
    }

    const confirmed = await this.tracking.confirmFromEvidence(order.id, evidence);

    if (!confirmed) {
      throw new ConflictException({
        code: 'SWAP_RESOLVE_NOT_CONFIRMED',
        message: 'Candidate transaction is not confirmed yet',
      });
    }

    await this.audit.log(
      {
        userId: auth.user.id,
        action: 'swap.order_resolved',
        entityType: 'swap_order',
        entityId: order.id,
        before: { reconciliationState: order.reconciliationState },
        after: { reconciliationState: 'CONFIRMED', txHash: evidence.txHash, action: 'confirm' },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { strict: true },
    );
  }

  async get(userId: string, orderId: string): Promise<SwapOrderDetail> {
    return this.detail(userId, orderId, []);
  }

  private async cancelUnsignedCloseOrders(
    executor: DbExecutor,
    userId: string,
    activeCloses: Array<{ orderId: string; tradeGroupId: string | null }>,
    meta: SwapMeta,
  ): Promise<void> {
    const staleBefore = new Date(Date.now() - 5_000);
    const unsignedStatuses = ['QUOTED', 'BUILT', 'APPROVAL_REQUIRED', 'READY'] as const;
    const orderIds = [...new Set(activeCloses.map((row) => row.orderId))];

    for (const orderId of orderIds) {
      const [order] = await executor
        .select({ id: swapOrders.id, status: swapOrders.status })
        .from(swapOrders)
        .where(
          and(
            eq(swapOrders.id, orderId),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, [...unsignedStatuses]),
            isNull(swapOrders.txHash),
            lt(swapOrders.updatedAt, staleBefore),
          ),
        )
        .limit(1);

      if (!order) continue;

      const [cancelled] = await executor
        .update(swapOrders)
        .set({ status: 'CANCELLED', cancelledAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, [...unsignedStatuses]),
            isNull(swapOrders.txHash),
            lt(swapOrders.updatedAt, staleBefore),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!cancelled) continue;

      await executor.insert(swapEvents).values({
        orderId: order.id,
        type: 'cancelled',
        payload: { reason: 'superseded', previousStatus: order.status },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_superseded',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status: 'CANCELLED', reason: 'superseded' },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor, strict: true },
      );
    }
  }

  // Lots are intentionally not reserved while the order is unsigned: a concurrent manual
  // sale can still change the group, and build/accounting fail closed if the remaining
  // amount is no longer sufficient. See ADR 0028 for the residual.
  private async validateCloseGroups(
    userId: string,
    chain: SwapChainCode,
    tokenIn: SwapToken,
    tokenOut: SwapToken,
    closeGroupIds: string[],
    amountIn: string,
    options: {
      executor?: DbExecutor;
      enforceTotal?: boolean;
      excludeOrderId?: string;
      supersede?: SwapMeta;
    } = {},
  ): Promise<{ assetId: string; rows: Array<{ id: string; remaining: string }> }> {
    const executor = options.executor ?? this.db;
    const enforceTotal = options.enforceTotal ?? true;

    if (!isCashEquivalentSymbol(tokenOut.symbol)) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_OUTPUT_NOT_CASH',
        message: 'Closing a position requires a cash-equivalent output asset',
      });
    }

    const asset = await this.assets.findForSwapToken(chain, tokenIn, executor);

    if (!asset || asset.isCashEquivalent) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_ASSET_INVALID',
        message: 'Closing a position requires a non-cash input asset',
      });
    }

    const rows = await executor
      .select({
        id: tradeGroups.id,
        assetId: tradeGroups.assetId,
        status: tradeGroups.status,
        remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
      })
      .from(tradeGroups)
      .leftJoin(lots, eq(lots.tradeGroupId, tradeGroups.id))
      .where(and(eq(tradeGroups.userId, userId), inArray(tradeGroups.id, closeGroupIds)))
      .groupBy(tradeGroups.id, tradeGroups.assetId, tradeGroups.status);

    if (rows.length !== closeGroupIds.length) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_GROUP_NOT_FOUND',
        message: 'One or more close groups were not found',
        details: { closeGroupIds },
      });
    }

    // Preserve the caller's selection order so multi-group closes and audit/detail
    // output stay deterministic across database query plans.
    const orderIndex = new Map(closeGroupIds.map((id, index) => [id, index]));
    rows.sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));

    const now = new Date();
    const nowSeconds = Math.floor(Date.now() / 1000);
    const activeStatusCondition = or(
      eq(swapOrders.status, 'SUBMITTED'),
      eq(swapOrders.status, 'PENDING'),
      and(eq(swapOrders.status, 'CONFIRMED'), isNull(swapOrders.accountingTransactionId)),
      and(eq(swapOrders.status, 'QUOTED'), gt(swapOrders.quoteExpiresAt, now)),
      and(
        inArray(swapOrders.status, ['BUILT', 'APPROVAL_REQUIRED', 'READY', 'AWAITING_SIGNATURE']),
        gt(swapOrders.deadline, nowSeconds),
      ),
    );
    const activeConditions = [
      eq(swapOrders.userId, userId),
      inArray(swapOrderCloseGroups.tradeGroupId, closeGroupIds),
    ];

    if (activeStatusCondition) activeConditions.push(activeStatusCondition);

    if (options.excludeOrderId) activeConditions.push(ne(swapOrders.id, options.excludeOrderId));

    let activeCloses = await executor
      .select({
        orderId: swapOrders.id,
        tradeGroupId: swapOrderCloseGroups.tradeGroupId,
      })
      .from(swapOrderCloseGroups)
      .innerJoin(swapOrders, eq(swapOrderCloseGroups.orderId, swapOrders.id))
      .where(and(...activeConditions));

    let total = new Decimal(0);

    for (const row of rows) {
      if (row.assetId !== asset.id) {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_ASSET_MISMATCH',
          message: 'Close group asset does not match the swap input asset',
          details: { tradeGroupId: row.id },
        });
      }

      if (row.status === 'closed') {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_CLOSED',
          message: 'A selected close group is already closed',
          details: { tradeGroupId: row.id },
        });
      }

      const remaining = decimal(row.remaining);

      if (remaining.lte(0)) {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_CLOSED',
          message: 'A selected close group has no remaining amount',
          details: { tradeGroupId: row.id },
        });
      }

      total = total.plus(remaining);
    }

    if (enforceTotal && total.lt(decimal(amountIn))) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_AMOUNT_MISMATCH',
        message: 'Swap amount exceeds the remaining amount of the selected close group',
        details: {
          closeGroupIds,
          amountIn: decimal(amountIn).toFixed(tokenIn.decimals),
          closeTotal: total.toFixed(tokenIn.decimals),
        },
      });
    }

    if (activeCloses.length > 0 && options.supersede) {
      await this.cancelUnsignedCloseOrders(executor, userId, activeCloses, options.supersede);
      activeCloses = await executor
        .select({
          orderId: swapOrders.id,
          tradeGroupId: swapOrderCloseGroups.tradeGroupId,
        })
        .from(swapOrderCloseGroups)
        .innerJoin(swapOrders, eq(swapOrderCloseGroups.orderId, swapOrders.id))
        .where(and(...activeConditions));
    }

    if (activeCloses.length > 0) {
      throw new ConflictException({
        code: 'SWAP_CLOSE_GROUP_BUSY',
        message: 'One or more close groups already have an active close order',
        details: { orderIds: [...new Set(activeCloses.map((row) => row.orderId))] },
      });
    }

    return {
      assetId: asset.id,
      rows: rows.map((row) => ({ id: row.id, remaining: row.remaining })),
    };
  }

  private async assertCloseGroupsUnchanged(order: SwapOrder): Promise<void> {
    const stored = await this.db
      .select()
      .from(swapOrderCloseGroups)
      .where(eq(swapOrderCloseGroups.orderId, order.id));

    if (stored.length === 0) return;

    if (stored.some((row) => !row.tradeGroupId)) {
      throw new BadRequestException({
        code: 'SWAP_CLOSE_GROUP_NOT_FOUND',
        message: 'A selected close group no longer exists',
      });
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);

    if (!tokenIn || !tokenOut) {
      throw new BadRequestException({
        code: 'SWAP_TOKEN_NOT_ALLOWED',
        message: 'Stored token is not in the current registry',
      });
    }

    const current = await this.validateCloseGroups(
      order.userId,
      order.chain as SwapChainCode,
      tokenIn,
      tokenOut,
      stored.map((row) => row.tradeGroupId as string),
      order.amountIn,
      { executor: this.db, enforceTotal: false, excludeOrderId: order.id },
    );
    const remainingById = new Map(current.rows.map((row) => [row.id, row.remaining]));

    for (const row of stored) {
      const remaining = remainingById.get(row.tradeGroupId as string);

      if (!remaining || decimal(remaining).lt(decimal(row.expectedAmount))) {
        throw new BadRequestException({
          code: 'SWAP_CLOSE_GROUP_CHANGED',
          message: 'A selected close group changed after the quote; request a new quote',
          details: { tradeGroupId: row.tradeGroupId },
        });
      }
    }
  }

  private async detail(
    userId: string,
    orderId: string,
    warnings: string[],
  ): Promise<SwapOrderDetail> {
    const order = await this.requireOrder(userId, orderId);
    await this.expireIfNeeded(order);
    const events = await this.db
      .select()
      .from(swapEvents)
      .where(eq(swapEvents.orderId, orderId))
      .orderBy(swapEvents.createdAt);
    const closeGroups = await this.db
      .select({ tradeGroupId: swapOrderCloseGroups.tradeGroupId })
      .from(swapOrderCloseGroups)
      .where(eq(swapOrderCloseGroups.orderId, orderId));

    return {
      ...this.summary(order),
      routerAddress: order.routerAddress,
      calldata: order.calldata,
      transactionValue: order.transactionValue,
      gasEstimate: order.gasEstimate,
      closeGroupIds: closeGroups
        .map((row) => row.tradeGroupId)
        .filter((id): id is string => Boolean(id)),
      errors: [...order.errors, ...warnings],
      events: events.map((event) => ({
        id: event.id,
        type: event.type,
        payload: event.payload,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  private summary(order: SwapOrder): SwapOrderSummary {
    const routeSummary = order.routeSummary as Record<string, unknown>;
    const routeValue = (value: unknown): string | null =>
      typeof value === 'string'
        ? value
        : typeof value === 'number' && Number.isFinite(value)
          ? String(value)
          : null;

    return {
      id: order.id,
      chain: order.chain as SwapChainCode,
      walletAddress: order.walletAddress,
      accountId: order.accountId,
      tokenIn: tokenFor(order.tokenIn, order.chain, order.tokenInSymbol),
      tokenOut: tokenFor(order.tokenOut, order.chain, order.tokenOutSymbol),
      amountIn: order.amountIn,
      amountOut: order.amountOut,
      executedAmountIn: order.executedAmountIn,
      executedAmountOut: order.executedAmountOut,
      amountInUsd: order.amountInUsd ?? routeValue(routeSummary.amountInUsd),
      amountOutUsd: routeValue(routeSummary.amountOutUsd),
      minOut: order.minOut,
      slippageBps: order.slippageBps,
      priceImpactBps: order.priceImpactBps,
      gasUsd: order.gasUsd,
      routeId: order.routeId,
      status: order.status,
      reconciliationState: order.reconciliationState,
      reconciliationCheckedAt: order.reconciliationCheckedAt?.toISOString() ?? null,
      reconciliationError: order.reconciliationError,
      matchedBy: order.matchedBy,
      quoteExpiresAt: order.quoteExpiresAt.toISOString(),
      builtAt: order.builtAt?.toISOString() ?? null,
      builtBlockNumber: order.builtBlockNumber,
      deadline: order.deadline,
      submittedAt: order.submittedAt?.toISOString() ?? null,
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      confirmations: order.confirmations,
      txHash: order.txHash,
      blockNumber: order.blockNumber,
      networkFeeWei: order.networkFeeWei,
      networkFeeUsd: order.networkFeeUsd,
      accountingTransactionId: order.accountingTransactionId,
      tradeGroupId: order.tradeGroupId,
      stopLossPct: order.stopLossPct,
      takeProfitPct: order.takeProfitPct,
      createdAt: order.createdAt.toISOString(),
    };
  }

  private async requireOrder(userId: string, orderId: string): Promise<SwapOrder> {
    const [order] = await this.db
      .select()
      .from(swapOrders)
      .where(and(eq(swapOrders.id, orderId), eq(swapOrders.userId, userId)))
      .limit(1);

    if (!order) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Swap order not found' });
    }

    return order;
  }

  private async expireIfNeeded(order: SwapOrder): Promise<boolean> {
    if (order.status !== 'QUOTED' || order.quoteExpiresAt.getTime() > Date.now()) return false;

    const expired = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'EXPIRED', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.status, 'QUOTED'),
            lte(swapOrders.quoteExpiresAt, new Date()),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return false;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'expired',
        payload: { quoteExpiresAt: order.quoteExpiresAt.toISOString() },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_expired',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: 'QUOTED' },
          after: { status: 'EXPIRED' },
        },
        { executor: tx, strict: true },
      );

      return true;
    });

    if (expired) order.status = 'EXPIRED';
    return expired;
  }

  private async decodeRecipient(data: string): Promise<string | null> {
    try {
      return (await decodeKyberSwapCalldata(data)).dstReceiver;
    } catch {
      return null;
    }
  }

  private async recordBuildFailure(order: SwapOrder, code: string, meta: SwapMeta): Promise<void> {
    const bounded = code.replaceAll(/[^A-Z0-9_]/g, '_').slice(0, 64);
    this.logger.warn(`Swap ${order.id} build failed: ${bounded}`);

    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({
          errors: [...order.errors, bounded].slice(-20),
          updatedAt: new Date(),
        })
        .where(and(eq(swapOrders.id, order.id), eq(swapOrders.userId, order.userId)))
        .returning({ id: swapOrders.id });

      if (!row) return;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'build_failed',
        payload: { code: bounded },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.build_failed',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status: order.status, code: bounded },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });
  }

  private assertEnabled(): void {
    if (!env.SWAP_ENABLED || env.SWAP_KILL_SWITCH) {
      throw new ServiceUnavailableException({
        code: 'SWAP_DISABLED',
        message: 'Swaps are disabled',
      });
    }
  }

  private async assertGasBalance(input: {
    chain: string;
    wallet: string;
    tokenInNative: boolean;
    amountInBase: string;
    gasEstimate: string;
  }): Promise<void> {
    let gasPrice: string | null;
    let nativeBalance: string | null;

    try {
      gasPrice = await this.rpc.getGasPrice(input.chain);
      nativeBalance = await this.rpc.getNativeBalance(input.chain, input.wallet);
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (gasPrice === null || nativeBalance === null) {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    const gasCost = BigInt(input.gasEstimate) * BigInt(gasPrice);
    const required = input.tokenInNative ? BigInt(input.amountInBase) + gasCost : gasCost;

    if (BigInt(nativeBalance) < required) {
      throw new BadRequestException({
        code: 'SWAP_INSUFFICIENT_GAS_BALANCE',
        message: 'Native balance is below the gas requirement',
      });
    }
  }

  private assertExecutionEnabled(chain: string): void {
    if (!executionEnabledForChain(chain)) {
      throw new ServiceUnavailableException({
        code: 'SWAP_EXECUTION_DISABLED',
        message: 'Swap execution is disabled for this chain',
      });
    }
  }

  private async assertCalldataAllowlisted(order: SwapOrder): Promise<void> {
    if (!order.calldata) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order has no stored calldata',
      });
    }

    if (!selectorAllowlist().includes(order.calldata.slice(0, 10).toLowerCase())) {
      throw new BadRequestException({
        code: 'SWAP_SELECTOR_NOT_ALLOWED',
        message: 'Calldata selector is not in the current allowlist',
      });
    }

    let decoded: DecodedKyberSwap;

    try {
      decoded = await decodeKyberSwapCalldata(order.calldata);
    } catch {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored calldata could not be decoded',
        details: { reason: 'SWAP_CALLDATA_INVALID' },
      });
    }

    if (!executorAllowlist(order.chain).includes(decoded.callTarget)) {
      throw new BadRequestException({
        code: 'SWAP_EXECUTOR_NOT_ALLOWED',
        message: 'Calldata executor is not in the current allowlist',
      });
    }

    if (!getSwapToken(order.chain, order.tokenIn) || !getSwapToken(order.chain, order.tokenOut)) {
      throw new BadRequestException({
        code: 'SWAP_TOKEN_NOT_ALLOWED',
        message: 'Stored token is not in the current registry',
      });
    }
  }

  private assertWallet(address: string | undefined, required = false): void {
    const allowlist = parseAddressList(env.SWAP_WALLET_ALLOWLIST);

    if (!address) {
      if (required || allowlist.length > 0) {
        throw new ForbiddenException({
          code: 'SWAP_WALLET_NOT_ALLOWED',
          message: 'A wallet address is required for swaps',
        });
      }
      return;
    }

    if (allowlist.length === 0) {
      if (required) {
        throw new ForbiddenException({
          code: 'SWAP_WALLET_NOT_ALLOWED',
          message: 'Swap wallet allowlist is not configured',
        });
      }
      return;
    }

    if (!allowlist.includes(normalizeAddress(address))) {
      throw new ForbiddenException({
        code: 'SWAP_WALLET_NOT_ALLOWED',
        message: 'Wallet is not in the swap allowlist',
      });
    }
  }

  private intentAudit(orderId: string) {
    return this.intents.audit(
      this.intents.create({ channel: 'onchain', kind: 'swap', intentId: orderId }),
    );
  }

  private assertProviderCooldown(): void {
    const retryAfterSeconds = this.providerCooldown.remainingSeconds();
    if (retryAfterSeconds <= 0) return;

    throw new ServiceUnavailableException({
      code: 'SWAP_RATE_LIMITED',
      message: 'Swap provider is cooling down after a rate limit',
      details: { retryAfterSeconds },
    });
  }

  private noteProviderError(error: unknown): void {
    if (error instanceof KyberApiError && error.code === 'SWAP_RATE_LIMITED') {
      this.providerCooldown.mark();
    }
  }

  private clearProviderCooldown(): void {
    this.providerCooldown.clear();
  }

  private providerError(error: unknown, fallbackCode: string): Error {
    if (error instanceof KyberApiError) {
      if (error.code === 'SWAP_RATE_LIMITED' || error.code === 'SWAP_PROVIDER_UNAVAILABLE') {
        return new ServiceUnavailableException({
          code: error.code,
          message: error.message,
          ...(error.code === 'SWAP_RATE_LIMITED'
            ? {
                details: {
                  retryAfterSeconds: Math.max(1, this.providerCooldown.remainingSeconds()),
                },
              }
            : {}),
        });
      }

      return new ServiceUnavailableException({
        code: fallbackCode,
        message: error.message,
      });
    }

    return new ServiceUnavailableException({
      code: 'SWAP_PROVIDER_UNAVAILABLE',
      message: 'Swap provider is unavailable',
    });
  }
}
