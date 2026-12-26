import { BadRequestException } from '@nestjs/common';
import type { SwapBalancesResponse, SwapConfigResponse } from '@nexter/contracts';
import { env, executionEnabledForChain } from '../../../shared/config/env';
import { decimal } from '../../../shared/money/decimal';
import type { SettingsService } from '../../settings/settings.service';
import type { EvmRpcService } from '../evm-rpc.service';
import { KYBER_SUPPORTED_SELECTORS } from '../kyber-calldata';
import type { KyberSwapClient } from '../kyber-swap.client';
import { selectorAllowlist } from '../swap-allowlists';
import {
  SWAP_CHAINS,
  getDynamicSwapTokens,
  getSwapChain,
  parseAddressList,
} from '../token-registry';
import { fromBaseUnits, swapLimits } from './shared';

export class SwapOverviewOperations {
  constructor(
    private readonly settings: SettingsService,
    private readonly kyber: KyberSwapClient,
    private readonly rpc: EvmRpcService,
  ) {}

  async config(): Promise<SwapConfigResponse> {
    const runtime = await this.settings.getRuntime();
    const limits = swapLimits(runtime);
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
}
