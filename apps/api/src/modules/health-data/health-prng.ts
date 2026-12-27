/** Deterministic PRNG helpers shared with the approved Airy Signal Health design. */
export function hashStr(value: string): number {
  let hash = 21_661_361;
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function seededNumber(key: string): number {
  return mulberry32(hashStr(key))();
}

export function seededIndex(key: string, length: number): number {
  const size = Math.max(1, Number(length) || 1);
  return Math.min(size - 1, Math.floor(seededNumber(key) * size));
}

export function mean(values: readonly number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function overlap(a: readonly string[] | string, b: readonly string[]): boolean {
  if (typeof a === 'string') return false;
  const set = new Set(a);
  return b.some((value) => set.has(value));
}
