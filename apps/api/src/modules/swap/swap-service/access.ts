import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { env, executionEnabledForChain } from '../../../shared/config/env';
import { parseAddressList } from '../token-registry';
import { normalizeAddress } from './shared';

export function assertSwapEnabled(): void {
  if (!env.SWAP_ENABLED || env.SWAP_KILL_SWITCH) {
    throw new ServiceUnavailableException({
      code: 'SWAP_DISABLED',
      message: 'Swaps are disabled',
    });
  }
}

export function assertSwapExecutionEnabled(chain: string): void {
  if (!executionEnabledForChain(chain)) {
    throw new ServiceUnavailableException({
      code: 'SWAP_EXECUTION_DISABLED',
      message: 'Swap execution is disabled for this chain',
    });
  }
}

export function assertSwapWallet(address: string | undefined, required = false): void {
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
