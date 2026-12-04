export function nextLogRange(range: number, error: unknown): number | null {
  const message = error instanceof Error ? error.message : String(error);

  if (!/limit exceeded|block range|free tier|too many|range/i.test(message)) return null;
  if (range <= 1) return null;

  return Math.max(1, Math.floor(range / 2));
}
