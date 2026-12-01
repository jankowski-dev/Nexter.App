type NamedGroup = { name: string };

export function selectGroupBadges(
  groupIds: readonly string[],
  groupById: ReadonlyMap<string, NamedGroup>,
  max = 2,
): { names: string[]; more: number } {
  const names: string[] = [];
  let knownCount = 0;

  for (const id of groupIds) {
    const group = groupById.get(id);
    if (!group) continue;
    knownCount += 1;
    if (names.length < Math.max(0, max)) names.push(group.name);
  }

  return { names, more: Math.max(0, knownCount - names.length) };
}
