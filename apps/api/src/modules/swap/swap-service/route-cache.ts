import type { KyberRouteResult } from '../kyber-swap.client';

const ROUTE_CACHE_TTL_MS = 10_000;
const ROUTE_CACHE_MAX_ENTRIES = 100;

export function routeCacheKey(input: {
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

export class SwapRouteCache {
  private readonly routeCache = new Map<string, { expiresAt: number; value: KyberRouteResult }>();
  private readonly routeInFlight = new Map<string, Promise<KyberRouteResult>>();

  takeCachedRoute(key: string): KyberRouteResult | null {
    const cached = this.routeCache.get(key);
    if (!cached) return null;
    this.routeCache.delete(key);
    return cached.expiresAt > Date.now() ? cached.value : null;
  }

  async getRouteWithCache(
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
}
