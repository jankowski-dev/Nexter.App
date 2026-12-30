import { describe, expect, it } from 'vitest';
import {
  canMoveFolder,
  computeDepth,
  maxRelativeDepth,
  subtreeIds,
  type FolderNode,
} from './files-tree';

function chain(...ids: string[]): FolderNode[] {
  return ids.map((id, index) => ({ id, parentId: index === 0 ? null : ids[index - 1]! }));
}

describe('folder tree helpers', () => {
  it('computes folder depth (root level folders have depth 1)', () => {
    const folders = chain('f1', 'f2', 'f3');
    expect(computeDepth(folders, null)).toBe(0);
    expect(computeDepth(folders, 'f1')).toBe(1);
    expect(computeDepth(folders, 'f2')).toBe(2);
    expect(computeDepth(folders, 'f3')).toBe(3);
  });

  it('returns subtree ids and relative subtree depth', () => {
    const folders: FolderNode[] = [
      { id: 'root', parentId: null },
      { id: 'a', parentId: 'root' },
      { id: 'b', parentId: 'root' },
      { id: 'a1', parentId: 'a' },
      { id: 'a2', parentId: 'a1' },
    ];
    expect(subtreeIds(folders, 'a')).toEqual(['a', 'a1', 'a2']);
    expect(subtreeIds(folders, 'b')).toEqual(['b']);
    expect(maxRelativeDepth(folders, 'a')).toBe(2);
    expect(maxRelativeDepth(folders, 'a1')).toBe(1);
    expect(maxRelativeDepth(folders, 'b')).toBe(0);
  });

  it('rejects self-moves and moves into own subtree', () => {
    const folders = chain('f1', 'f2', 'f3');
    expect(canMoveFolder(folders, 'f1', 'f1')).toEqual({ ok: false, code: 'FOLDER_CYCLE' });
    expect(canMoveFolder(folders, 'f2', 'f2')).toEqual({ ok: false, code: 'FOLDER_CYCLE' });
    expect(canMoveFolder(folders, 'f1', 'f3')).toEqual({ ok: false, code: 'FOLDER_CYCLE' });
    expect(canMoveFolder(folders, 'f2', 'f1')).toEqual({ ok: true });
    expect(canMoveFolder(folders, 'f2', null)).toEqual({ ok: true });
  });

  it('enforces the maximum nesting depth of 10', () => {
    const ten = chain('d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'd10');
    const leaf: FolderNode = { id: 'leaf', parentId: null };
    const withLeaf = [...ten, leaf];

    expect(canMoveFolder(withLeaf, 'leaf', 'd9')).toEqual({ ok: true });
    expect(canMoveFolder(withLeaf, 'leaf', 'd10')).toEqual({
      ok: false,
      code: 'FOLDER_DEPTH_EXCEEDED',
    });
    expect(canMoveFolder(withLeaf, 'd10', null)).toEqual({ ok: true });
    expect(canMoveFolder(withLeaf, 'd1', 'd10')).toEqual({ ok: false, code: 'FOLDER_CYCLE' });

    const nested: FolderNode[] = [
      ...chain('d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9'),
      { id: 'x', parentId: null },
      { id: 'x1', parentId: 'x' },
    ];
    expect(canMoveFolder(nested, 'x', 'd9')).toEqual({
      ok: false,
      code: 'FOLDER_DEPTH_EXCEEDED',
    });
  });
});
