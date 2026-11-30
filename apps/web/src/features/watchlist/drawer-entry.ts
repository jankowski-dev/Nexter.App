type DrawerEntryLike = { id: string; updatedAt: string };

export function selectDrawerEntry<T extends DrawerEntryLike>(
  entries: readonly T[],
  snapshot: T | null,
  id: string | null,
): T | null {
  if (!id) return null;

  const liveEntry = entries.find((entry) => entry.id === id) ?? null;
  if (!snapshot || snapshot.id !== id) return liveEntry;
  if (!liveEntry) return snapshot;

  const snapshotUpdatedAt = Date.parse(snapshot.updatedAt);
  const liveUpdatedAt = Date.parse(liveEntry.updatedAt);
  if (!Number.isFinite(snapshotUpdatedAt) || !Number.isFinite(liveUpdatedAt)) return liveEntry;

  return snapshotUpdatedAt >= liveUpdatedAt ? snapshot : liveEntry;
}
