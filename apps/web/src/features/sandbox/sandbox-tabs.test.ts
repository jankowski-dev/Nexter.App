import { describe, expect, it } from 'vitest';
import { SANDBOX_PATH, sandboxHashForTab, sandboxTabFromHash, sandboxTabs } from './sandbox-tabs';

describe('sandbox navigation and tabs', () => {
  it('keeps the Песочница page at /sandbox', () => {
    expect(SANDBOX_PATH).toBe('/trading/sandbox');
  });

  it('lists the two factory sections in order', () => {
    expect(sandboxTabs.map((tab) => tab.label)).toEqual(['Стратегии', 'Прогон']);
  });

  it('deep-links factory tabs and maps every legacy hash to Прогон', () => {
    expect(sandboxTabFromHash(undefined)).toBe('replay');
    expect(sandboxTabFromHash('')).toBe('replay');
    expect(sandboxTabFromHash('#unknown')).toBe('replay');
    expect(sandboxTabFromHash('#overview')).toBe('replay');
    expect(sandboxTabFromHash('#runs')).toBe('replay');
    expect(sandboxTabFromHash('#journal')).toBe('replay');
    expect(sandboxTabFromHash('#reports')).toBe('replay');
    expect(sandboxTabFromHash('#strategies')).toBe('strategies');
    expect(sandboxTabFromHash('#replay')).toBe('replay');
    for (const tab of sandboxTabs) {
      expect(sandboxTabFromHash(sandboxHashForTab(tab.value))).toBe(tab.value);
    }
  });
});
