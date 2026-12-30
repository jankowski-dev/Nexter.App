import type { SelectionAnchor } from './files-types';

export interface SelectionToken {
  kind: 'file' | 'folder';
  id: string;
}

export interface SelectionSnapshot {
  files: ReadonlySet<string>;
  folders: ReadonlySet<string>;
  anchor: SelectionAnchor;
}

export interface SelectionPatch {
  files: Set<string>;
  folders: Set<string>;
  anchor: SelectionAnchor;
}

/** Applies OS-like click selection: plain click, Ctrl/Cmd toggle and Shift range over the grid order. */
export function applyTileSelection(
  snapshot: SelectionSnapshot,
  tokens: readonly SelectionToken[],
  kind: 'file' | 'folder',
  id: string,
  mods: { ctrl: boolean; shift: boolean },
): SelectionPatch {
  if (mods.shift) {
    const index = tokens.findIndex((token) => token.kind === kind && token.id === id);
    if (index < 0) {
      return {
        files: new Set(snapshot.files),
        folders: new Set(snapshot.folders),
        anchor: snapshot.anchor,
      };
    }
    let anchorIndex = snapshot.anchor
      ? tokens.findIndex(
          (token) => token.kind === snapshot.anchor!.kind && token.id === snapshot.anchor!.id,
        )
      : -1;
    if (anchorIndex < 0) anchorIndex = index;
    const range = tokens.slice(Math.min(anchorIndex, index), Math.max(anchorIndex, index) + 1);
    const files = new Set(mods.ctrl ? snapshot.files : []);
    const folders = new Set(mods.ctrl ? snapshot.folders : []);
    for (const token of range) {
      if (token.kind === 'file') files.add(token.id);
      else folders.add(token.id);
    }
    return { files, folders, anchor: snapshot.anchor ?? { kind, id } };
  }
  if (mods.ctrl) {
    const files = new Set(snapshot.files);
    const folders = new Set(snapshot.folders);
    const target = kind === 'file' ? files : folders;
    if (target.has(id)) target.delete(id);
    else target.add(id);
    return { files, folders, anchor: { kind, id } };
  }
  return {
    files: kind === 'file' ? new Set([id]) : new Set(),
    folders: kind === 'folder' ? new Set([id]) : new Set(),
    anchor: { kind, id },
  };
}
