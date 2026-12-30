import { FILE_FOLDER_MAX_DEPTH } from '@nexter/contracts';

export interface FolderNode {
  id: string;
  parentId: string | null;
}

export type CanMoveResult =
  { ok: true } | { ok: false; code: 'FOLDER_CYCLE' | 'FOLDER_DEPTH_EXCEEDED' };

function indexFolders(folders: readonly FolderNode[]): Map<string, FolderNode> {
  return new Map(folders.map((folder) => [folder.id, folder]));
}

/** Depth of an existing folder (root-level folders have depth 1); `null` (root) is 0. */
export function computeDepth(folders: readonly FolderNode[], folderId: string | null): number {
  if (!folderId) return 0;

  const byId = indexFolders(folders);
  const seen = new Set<string>();
  let currentId: string | null = folderId;
  let depth = 0;

  while (currentId) {
    if (seen.has(currentId)) break;
    const current = byId.get(currentId);
    if (!current) break;
    seen.add(currentId);
    depth += 1;
    currentId = current.parentId;
  }

  return depth;
}

/** Ids of the folder and all descendants (breadth-first, cycle-safe). */
export function subtreeIds(folders: readonly FolderNode[], folderId: string): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const list = childrenByParent.get(folder.parentId) ?? [];
    list.push(folder.id);
    childrenByParent.set(folder.parentId, list);
  }

  const result: string[] = [];
  const seen = new Set<string>();
  const queue = [folderId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    for (const childId of childrenByParent.get(id) ?? []) queue.push(childId);
  }

  return result;
}

/** Max depth of descendants relative to the folder itself (leaf = 0). */
export function maxRelativeDepth(folders: readonly FolderNode[], folderId: string): number {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const list = childrenByParent.get(folder.parentId) ?? [];
    list.push(folder.id);
    childrenByParent.set(folder.parentId, list);
  }

  const seen = new Set<string>();
  let maxDepth = 0;
  const visit = (id: string, depth: number): void => {
    if (seen.has(id)) return;
    seen.add(id);
    if (depth > maxDepth) maxDepth = depth;
    for (const childId of childrenByParent.get(id) ?? []) visit(childId, depth + 1);
  };
  visit(folderId, 0);
  return maxDepth;
}

export function canMoveFolder(
  folders: readonly FolderNode[],
  folderId: string,
  newParentId: string | null,
  maxDepth = FILE_FOLDER_MAX_DEPTH,
): CanMoveResult {
  if (newParentId === folderId) {
    return { ok: false, code: 'FOLDER_CYCLE' };
  }
  if (newParentId && subtreeIds(folders, folderId).includes(newParentId)) {
    return { ok: false, code: 'FOLDER_CYCLE' };
  }

  const parentDepth = newParentId === null ? 0 : computeDepth(folders, newParentId);
  const resultingDepth = parentDepth + 1 + maxRelativeDepth(folders, folderId);
  if (resultingDepth > maxDepth) {
    return { ok: false, code: 'FOLDER_DEPTH_EXCEEDED' };
  }

  return { ok: true };
}
