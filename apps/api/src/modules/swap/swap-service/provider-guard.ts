import { ServiceUnavailableException } from '@nestjs/common';
import { KyberApiError } from '../kyber-swap.client';
import { SwapProviderCooldown } from '../swap-provider-cooldown';

export class SwapProviderGuard {
  private readonly providerCooldown = new SwapProviderCooldown();

  assertProviderCooldown(): void {
    const retryAfterSeconds = this.providerCooldown.remainingSeconds();
    if (retryAfterSeconds <= 0) return;

    throw new ServiceUnavailableException({
      code: 'SWAP_RATE_LIMITED',
      message: 'Swap provider is cooling down after a rate limit',
      details: { retryAfterSeconds },
    });
  }

  noteProviderError(error: unknown): void {
    if (error instanceof KyberApiError && error.code === 'SWAP_RATE_LIMITED') {
      this.providerCooldown.mark();
    }
  }

  clearProviderCooldown(): void {
    this.providerCooldown.clear();
  }

  providerError(error: unknown, fallbackCode: string): Error {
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
