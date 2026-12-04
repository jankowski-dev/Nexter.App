import { describe, expect, it } from 'vitest';
import { nextLogRange } from './indexer-range';

describe('nextLogRange', () => {
  it('halves a range on a provider range error', () => {
    expect(nextLogRange(50, new Error('limit exceeded'))).toBe(25);
    expect(nextLogRange(9, new Error('block range is too wide'))).toBe(4);
  });

  it('returns null when a single block still fails', () => {
    expect(nextLogRange(1, new Error('limit exceeded'))).toBeNull();
  });

  it('returns null for unrelated errors', () => {
    expect(nextLogRange(50, new Error('timeout'))).toBeNull();
  });
});
