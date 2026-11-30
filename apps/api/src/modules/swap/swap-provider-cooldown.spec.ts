import { describe, expect, it } from 'vitest';
import { SwapProviderCooldown } from './swap-provider-cooldown';

describe('swap provider cooldown', () => {
  it('blocks retries for the cooldown window and then expires', () => {
    const cooldown = new SwapProviderCooldown(15_000);
    cooldown.mark(1_000);
    expect(cooldown.remainingSeconds(1_000)).toBe(15);
    expect(cooldown.remainingSeconds(10_000)).toBe(6);
    expect(cooldown.remainingSeconds(16_000)).toBe(0);
  });

  it('does not shorten an active cooldown when marked again', () => {
    const cooldown = new SwapProviderCooldown(15_000);
    cooldown.mark(1_000);
    cooldown.mark(5_000);
    expect(cooldown.remainingSeconds(5_000)).toBe(15);
  });

  it('clears on a successful provider call', () => {
    const cooldown = new SwapProviderCooldown(15_000);
    cooldown.mark(1_000);
    cooldown.clear();
    expect(cooldown.remainingSeconds(1_000)).toBe(0);
  });
});
