import { BadRequestException } from '@nestjs/common';
import { swapEvents, swapOrderCloseGroups, swapOrders, type Database } from '@nexter/db';
import type {
  SwapChainCode,
  SwapOrderDetail,
  SwapQuoteRequest,
  SwapToken,
} from '@nexter/contracts';
import { AuditService } from '../../../shared/audit/audit.service';
import { decimal } from '../../../shared/money/decimal';
import type { AccountsService } from '../../accounting/accounts.service';
import type { AssetsService } from '../../accounting/assets.service';
import type { SettingsService } from '../../settings/settings.service';
import type { KyberSwapClient } from '../kyber-swap.client';
import { normalizeUsd } from '../swap-step-up';
import { getSwapChain, getSwapToken, isCashEquivalentSymbol } from '../token-registry';
import { assertSwapEnabled, assertSwapWallet } from './access';
import type { SwapCloseGroups } from './close-groups';
import type { SwapMarketImpact } from './market-impact';
import type { SwapOrderAccess } from './order-access';
import type { SwapProviderGuard } from './provider-guard';
import { routeCacheKey, type SwapRouteCache } from './route-cache';
import {
  fractionToPriceImpactBps,
  fromBaseUnits,
  normalizeAddress,
  swapLimits,
  toBaseUnits,
  usdToPriceImpactBps,
  type SwapMeta,
} from './shared';

export class SwapQuoteOperations {
  constructor(
    private readonly db: Database,
    private readonly kyber: KyberSwapClient,
    private readonly accounts: AccountsService,
    private readonly assets: AssetsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly orderAccess: SwapOrderAccess,
    private readonly closeGroups: SwapCloseGroups,
    private readonly providerGuard: SwapProviderGuard,
    private readonly routeCache: SwapRouteCache,
    private readonly marketImpact: SwapMarketImpact,
  ) {}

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

  async quote(userId: string, input: SwapQuoteRequest, meta: SwapMeta): Promise<SwapOrderDetail> {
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

    let accountId: string | null = input.accountId ?? null;
    if (accountId) {
      await this.accounts.requireWalletForChain(userId, accountId, input.chain);
    } else {
      accountId = await this.fundedWalletForSwap(userId, input.chain, tokenIn, input.amountIn);
    }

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

    if (input.closeGroupIds) {
      await this.closeGroups.validateCloseGroups(
        userId,
        input.chain,
        tokenIn,
        tokenOut,
        input.closeGroupIds,
        input.amountIn,
        { supersede: meta },
      );
    }

    const cacheKey = routeCacheKey({
      chain: input.chain,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      amountInBase,
      slippageBps,
      walletAddress: input.walletAddress,
    });
    let route = this.routeCache.takeCachedRoute(cacheKey);

    if (!route) {
      this.providerGuard.assertProviderCooldown();
      try {
        route = await this.kyber.getRoutes({
          chain: input.chain,
          tokenIn: tokenIn.address,
          tokenOut: tokenOut.address,
          amountInBase,
          walletAddress: input.walletAddress,
          slippageBps,
        });
        this.providerGuard.clearProviderCooldown();
      } catch (error) {
        this.providerGuard.noteProviderError(error);
        throw this.providerGuard.providerError(error, 'SWAP_QUOTE_FAILED');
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
        const closeGroups = await this.closeGroups.validateCloseGroups(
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
            ...this.orderAccess.intentAudit(created.id),
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return created;
    });

    return this.orderAccess.detail(userId, order.id, warnings);
  }
}
