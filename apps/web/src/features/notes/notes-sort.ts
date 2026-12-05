import type { Note } from '@nexter/contracts';

export function sortNotes(
  notes: Note[],
  sort: 'updated' | 'created',
  direction: 'asc' | 'desc' = 'desc',
): Note[] {
  const field = sort === 'updated' ? 'updatedAt' : 'createdAt';
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...notes].sort((left, right) => {
    if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
    return left[field].localeCompare(right[field]) * multiplier;
  });
}
