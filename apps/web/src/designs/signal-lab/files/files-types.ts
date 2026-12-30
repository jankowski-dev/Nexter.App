import type { FileFolder, FileItem } from '@nexter/contracts';
import type { useFilesV2Mutations } from '@/features/files/files-v2-data';
import type { FilesLineIconName } from './files-icons';

export type FilesV2Mutations = ReturnType<typeof useFilesV2Mutations>;
export type ShowToast = (message: string, icon?: FilesLineIconName) => void;

export interface DragPayload {
  kind: 'file' | 'folder';
  id: string;
  name: string;
}

export type ConfirmState =
  | { kind: 'trash-file'; file: FileItem }
  | { kind: 'trash-files'; files: FileItem[] }
  | { kind: 'purge-file'; file: FileItem }
  | { kind: 'purge-files'; files: FileItem[] }
  | { kind: 'delete-folder'; folder: FileFolder }
  | { kind: 'delete-selection'; files: FileItem[]; folders: FileFolder[] }
  | { kind: 'empty-trash' };

export type ModalState =
  | { type: 'new-folder'; parentId: string | null }
  | { type: 'rename-folder'; folder: FileFolder }
  | { type: 'rename-file'; file: FileItem }
  | {
      type: 'move';
      files: FileItem[];
      folders: FileFolder[];
      excludeIds: string[];
      currentParent?: string | null;
    }
  | { type: 'confirm'; confirm: ConfirmState };

export type MenuState =
  | { kind: 'file'; x: number; y: number; file: FileItem }
  | { kind: 'folder'; x: number; y: number; folder: FileFolder }
  | { kind: 'background'; x: number; y: number }
  | { kind: 'sort'; x: number; y: number };

export type SelectionAnchor = { kind: 'file' | 'folder'; id: string } | null;

export async function runSequential<T>(
  items: readonly T[],
  task: (item: T) => Promise<unknown>,
): Promise<{ ok: number; failed: number; firstError: unknown }> {
  let ok = 0;
  let failed = 0;
  let firstError: unknown = null;
  for (const item of items) {
    try {
      await task(item);
      ok += 1;
    } catch (error) {
      failed += 1;
      if (firstError === null) firstError = error;
    }
  }
  return { ok, failed, firstError };
}
