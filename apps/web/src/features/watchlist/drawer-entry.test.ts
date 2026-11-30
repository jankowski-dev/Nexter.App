import { describe, expect, it } from 'vitest';
import { selectDrawerEntry } from './drawer-entry';

type TestEntry = {
  id: string;
  updatedAt: string;
  groupIds: string[];
};

function entry(overrides: Partial<TestEntry> & Pick<TestEntry, 'id'>): TestEntry {
  return {
    updatedAt: '2026-11-30T10:00:00.000Z',
    groupIds: ['default'],
    ...overrides,
  };
}

describe('selectDrawerEntry', () => {
  it('prefers a newer snapshot over the stale list entry', () => {
    const live = entry({ id: 'token-1', updatedAt: '2026-11-30T10:00:00.000Z' });
    const snapshot = entry({
      id: 'token-1',
      updatedAt: '2026-11-30T10:05:00.000Z',
      groupIds: ['default', 'robots'],
    });

    expect(selectDrawerEntry([live], snapshot, 'token-1')).toBe(snapshot);
  });

  it('keeps a refreshed list entry when it is newer than the snapshot', () => {
    const live = entry({
      id: 'token-1',
      updatedAt: '2026-11-30T10:06:00.000Z',
      groupIds: ['default', 'robots', 'watch'],
    });
    const snapshot = entry({
      id: 'token-1',
      updatedAt: '2026-11-30T10:05:00.000Z',
      groupIds: ['default', 'robots'],
    });

    expect(selectDrawerEntry([live], snapshot, 'token-1')).toBe(live);
  });

  it('prefers the snapshot when both entries have the same timestamp', () => {
    const live = entry({ id: 'token-1', groupIds: ['default'] });
    const snapshot = entry({ id: 'token-1', groupIds: ['default', 'robots'] });

    expect(selectDrawerEntry([live], snapshot, 'token-1')).toBe(snapshot);
  });

  it('ignores a snapshot left over from another token', () => {
    const live = entry({ id: 'token-1' });
    const snapshot = entry({ id: 'token-2', groupIds: ['default', 'robots'] });

    expect(selectDrawerEntry([live], snapshot, 'token-1')).toBe(live);
  });

  it('falls back to a matching snapshot before the list has loaded', () => {
    const snapshot = entry({ id: 'token-1', groupIds: ['default', 'robots'] });

    expect(selectDrawerEntry([], snapshot, 'token-1')).toBe(snapshot);
  });

  it('returns null without an open token', () => {
    expect(selectDrawerEntry([entry({ id: 'token-1' })], null, null)).toBeNull();
  });
});
