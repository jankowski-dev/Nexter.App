import { describe, expect, it } from 'vitest';
import { applyTileSelection, type SelectionToken } from './files-selection';

const tokens: SelectionToken[] = [
  { kind: 'folder', id: 'f1' },
  { kind: 'folder', id: 'f2' },
  { kind: 'file', id: 'a' },
  { kind: 'file', id: 'b' },
  { kind: 'file', id: 'c' },
];

const empty = { files: new Set<string>(), folders: new Set<string>(), anchor: null };

describe('applyTileSelection', () => {
  it('selects a single item on plain click', () => {
    const result = applyTileSelection(empty, tokens, 'file', 'b', { ctrl: false, shift: false });
    expect([...result.files]).toEqual(['b']);
    expect([...result.folders]).toEqual([]);
    expect(result.anchor).toEqual({ kind: 'file', id: 'b' });

    const folder = applyTileSelection(result, tokens, 'folder', 'f2', {
      ctrl: false,
      shift: false,
    });
    expect([...folder.files]).toEqual([]);
    expect([...folder.folders]).toEqual(['f2']);
  });

  it('toggles items on Ctrl click without dropping the other kind', () => {
    const first = applyTileSelection(empty, tokens, 'folder', 'f1', { ctrl: true, shift: false });
    expect([...first.folders]).toEqual(['f1']);
    expect(first.anchor).toEqual({ kind: 'folder', id: 'f1' });

    const second = applyTileSelection(first, tokens, 'file', 'a', { ctrl: true, shift: false });
    expect([...second.folders]).toEqual(['f1']);
    expect([...second.files]).toEqual(['a']);

    const third = applyTileSelection(second, tokens, 'folder', 'f1', { ctrl: true, shift: false });
    expect([...third.folders]).toEqual([]);
    expect([...third.files]).toEqual(['a']);
  });

  it('selects a range across folders and files on Shift click', () => {
    const anchor = applyTileSelection(empty, tokens, 'folder', 'f2', { ctrl: false, shift: false });
    const range = applyTileSelection(anchor, tokens, 'file', 'b', { ctrl: false, shift: true });
    expect([...range.folders]).toEqual(['f2']);
    expect([...range.files]).toEqual(['a', 'b']);
    expect(range.anchor).toEqual({ kind: 'folder', id: 'f2' });

    const reversed = applyTileSelection(range, tokens, 'folder', 'f1', {
      ctrl: false,
      shift: true,
    });
    expect([...reversed.folders]).toEqual(['f1', 'f2']);
    expect([...reversed.files]).toEqual([]);
  });

  it('extends the range with Ctrl+Shift', () => {
    const base = applyTileSelection(empty, tokens, 'file', 'c', { ctrl: false, shift: false });
    const anchor = applyTileSelection(empty, tokens, 'folder', 'f1', { ctrl: false, shift: false });
    const extended = applyTileSelection({ ...base, anchor: anchor.anchor }, tokens, 'file', 'b', {
      ctrl: true,
      shift: true,
    });
    expect([...extended.files].sort()).toEqual(['a', 'b', 'c']);
    expect([...extended.folders]).toEqual(['f1', 'f2']);
  });
});
