import { useRef, useState, type DragEvent as ReactDragEvent } from 'react';
import type { FileFolder, FileItem } from '@nexter/contracts';
import { mapFilesError } from '@/features/files/files-v2-data';
import { folderDropAllowed, folderTargetLabel, type FilesV2TabId } from './files-model';
import type { DragPayload, FilesV2Mutations, ShowToast } from './files-types';

const DRAG_MIME = 'application/x-nexter-files';

function isOsFileDrag(event: { dataTransfer: DataTransfer | null }): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

export interface UseFilesDndInput {
  folders: readonly FileFolder[];
  files: readonly FileItem[];
  tab: FilesV2TabId;
  bodyTargetFolder: string | null;
  mutations: FilesV2Mutations;
  showToast: ShowToast;
  startUploads: (files: File[], targetOverride?: string | null) => Promise<void>;
  onRemoveSelectedFile: (id: string) => void;
  onRemoveSelectedFolder: (id: string) => void;
}

export function useFilesDnd({
  folders,
  files,
  tab,
  bodyTargetFolder,
  mutations,
  showToast,
  startUploads,
  onRemoveSelectedFile,
  onRemoveSelectedFolder,
}: UseFilesDndInput) {
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const dragRef = useRef<DragPayload | null>(null);

  const readDragPayload = (event: ReactDragEvent): DragPayload | null => {
    try {
      const raw = event.dataTransfer?.getData(DRAG_MIME);
      if (raw) return JSON.parse(raw) as DragPayload;
    } catch {
      /* ignore malformed drag payload */
    }
    return dragRef.current;
  };

  const startDrag = (payload: DragPayload, event: ReactDragEvent) => {
    dragRef.current = payload;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload));
    event.dataTransfer.setData('text/plain', payload.name);
  };

  const handleDropPayload = async (payload: DragPayload, targetId: string | null) => {
    if (payload.kind === 'file') {
      const file = files.find((item) => item.id === payload.id);
      if (!file) return;
      if (file.deletedAt) {
        showToast('Файл в корзине — сначала восстановите его', 'info');
        return;
      }
      const targetLabel = folderTargetLabel(folders, targetId);
      if ((file.folderId ?? null) === targetId) {
        showToast(`Файл уже в папке «${targetLabel}»`, 'info');
        return;
      }
      try {
        await mutations.updateFile.mutateAsync({ id: file.id, body: { folderId: targetId } });
        onRemoveSelectedFile(file.id);
        showToast(`Файл «${file.name}» перемещён в «${targetLabel}»`, 'move');
      } catch (error) {
        showToast(mapFilesError(error, 'Не удалось переместить файл'), 'alert');
      }
      return;
    }
    const folder = folders.find((item) => item.id === payload.id);
    if (!folder) return;
    const targetLabel = folderTargetLabel(folders, targetId);
    if (!folderDropAllowed(folders, folder.id, targetId)) {
      showToast(`Папку нельзя переместить в «${targetLabel}»`, 'alert');
      return;
    }
    if ((folder.parentId ?? null) === targetId) {
      showToast(`Папка уже в «${targetLabel}»`, 'info');
      return;
    }
    try {
      await mutations.updateFolder.mutateAsync({ id: folder.id, body: { parentId: targetId } });
      onRemoveSelectedFolder(folder.id);
      showToast(`Папка «${folder.name}» перемещена в «${targetLabel}»`, 'move');
    } catch (error) {
      showToast(mapFilesError(error, 'Не удалось переместить папку'), 'alert');
    }
  };

  return {
    dropTarget,
    setDropTarget,
    onFolderDragStart: (folder: FileFolder, event: ReactDragEvent) =>
      startDrag({ kind: 'folder', id: folder.id, name: folder.name }, event),
    onFileDragStart: (file: FileItem, event: ReactDragEvent) =>
      startDrag({ kind: 'file', id: file.id, name: file.name }, event),
    onDragEnd: () => {
      dragRef.current = null;
      setDropTarget(null);
    },
    onFolderDragOver: (folder: FileFolder, event: ReactDragEvent) => {
      if (!dragRef.current && !isOsFileDrag(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = dragRef.current ? 'move' : 'copy';
      if (dropTarget !== folder.id) setDropTarget(folder.id);
    },
    onFolderDragLeave: (folder: FileFolder, event: ReactDragEvent) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      if (dropTarget === folder.id) setDropTarget(null);
    },
    onFolderDrop: (folder: FileFolder, event: ReactDragEvent) => {
      const osFiles = event.dataTransfer?.files;
      if (osFiles && osFiles.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        setDropTarget(null);
        void startUploads(Array.from(osFiles), folder.id);
        return;
      }
      const payload = readDragPayload(event);
      if (!payload) return;
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(null);
      void handleDropPayload(payload, folder.id);
    },
    onBodyDragOver: (event: ReactDragEvent) => {
      if (!dragRef.current && !isOsFileDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = dragRef.current ? 'move' : 'copy';
      if (dropTarget !== 'body') setDropTarget('body');
    },
    onBodyDragLeave: (event: ReactDragEvent) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      if (dropTarget === 'body') setDropTarget(null);
    },
    onBodyDrop: (event: ReactDragEvent) => {
      const osFiles = event.dataTransfer?.files;
      if (osFiles && osFiles.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        setDropTarget(null);
        void startUploads(Array.from(osFiles), bodyTargetFolder);
        return;
      }
      const payload = readDragPayload(event);
      if (!payload) return;
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(null);
      if (tab === 'trash') {
        showToast('Файл в корзине — сначала восстановите его', 'info');
        return;
      }
      void handleDropPayload(payload, bodyTargetFolder);
    },
    onCrumbDragOver: (targetId: string | null, event: ReactDragEvent) => {
      if (!dragRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      const key = targetId ?? 'root';
      if (dropTarget !== key) setDropTarget(key);
    },
    onCrumbDrop: (targetId: string | null, event: ReactDragEvent) => {
      const payload = readDragPayload(event);
      if (!payload) return;
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(null);
      void handleDropPayload(payload, targetId);
    },
  };
}
