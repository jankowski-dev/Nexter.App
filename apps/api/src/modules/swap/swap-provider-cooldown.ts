/**
 * A process-local cooldown after the swap provider returns 429.
 *
 * The public KyberSwap fallback has a low shared quota. Without a cooldown,
 * every preview refetch and every manual retry hits the provider again and
 * keeps the quota exhausted. The cooldown lets the provider recover and makes
 * retries cheap for the API.
 */
export class SwapProviderCooldown {
  private until = 0;

  constructor(private readonly cooldownMs = 15_000) {}

  remainingMs(now = Date.now()): number {
    return Math.max(0, this.until - now);
  }

  remainingSeconds(now = Date.now()): number {
    return Math.ceil(this.remainingMs(now) / 1000);
  }

  mark(now = Date.now()): void {
    this.until = Math.max(this.until, now + this.cooldownMs);
  }

  clear(): void {
    this.until = 0;
  }
}
