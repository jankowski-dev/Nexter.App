import type { FileFolder, FileItem } from '@nexter/contracts';
import { downloadFile, mapFilesError } from '@/features/files/files-v2-data';
import { folderTargetLabel, normalizeEntityName, subtreeFolderIds } from './files-model';
import type { ConfirmState, FilesV2Mutations, ModalState, ShowToast } from './files-types';
import { runSequential } from './files-types';

export interface UseFilesActionsInput {
  folders: readonly FileFolder[];
  folderId: string | null;
  mutations: FilesV2Mutations;
  showToast: ShowToast;
  clearSelection: () => void;
  setSelectedFiles: (updater: (prev: Set<string>) => Set<string>) => void;
  setSelectedFolders: (updater: (prev: Set<string>) => Set<string>) => void;
  setFolderId: (id: string | null) => void;
  setLastFolderId: (id: string | null) => void;
  setModal: (modal: ModalState | null) => void;
}

export function useFilesActions({
  folders,
  mutations,
  folderId,
  showToast,
  clearSelection,
  setSelectedFiles,
  setSelectedFolders,
  setFolderId,
  setLastFolderId,
  setModal,
}: UseFilesActionsInput) {
  const downloadOne = async (file: FileItem) => {
    if (file.deletedAt) {
      showToast('Файл в корзине — сначала восстановите его', 'info');
      return;
    }
    try {
      await downloadFile(file);
      showToast(`Скачивание: ${file.name}`, 'download');
    } catch (error) {
      showToast(mapFilesError(error, 'Не удалось скачать файл'), 'alert');
    }
  };

  const restoreOne = async (file: FileItem): Promise<string | null> => {
    try {
      await mutations.restoreFile.mutateAsync(file.id);
      setSelectedFiles((prev) => {
        const next = new Set(prev);
        next.delete(file.id);
        return next;
      });
      showToast(`Файл восстановлен: ${file.name}`, 'restore');
      return null;
    } catch (error) {
      return mapFilesError(error, 'Не удалось восстановить файл');
    }
  };

  const restoreMany = async (targets: FileItem[]) => {
    const result = await runSequential(targets, (file) =>
      mutations.restoreFile.mutateAsync(file.id),
    );
    clearSelection();
    if (result.ok > 0) {
      const base =
        targets.length === 1
          ? `Файл восстановлен: ${targets[0]!.name}`
          : `Восстановлено файлов: ${result.ok}`;
      showToast(result.failed > 0 ? `${base} · ошибок: ${result.failed}` : base, 'restore');
    } else if (result.failed > 0) {
      showToast(mapFilesError(result.firstError, 'Не удалось восстановить файлы'), 'alert');
    }
  };

  const toggleFavorite = async (targetFiles: FileItem[], targetFolders: FileFolder[]) => {
    const count = targetFiles.length + targetFolders.length;
    if (count === 0) return;
    const next = !(
      targetFiles.every((file) => file.favorite) && targetFolders.every((folder) => folder.favorite)
    );
    const results = await Promise.allSettled([
      ...targetFiles.map((file) =>
        mutations.updateFile.mutateAsync({ id: file.id, body: { favorite: next } }),
      ),
      ...targetFolders.map((folder) =>
        mutations.updateFolder.mutateAsync({ id: folder.id, body: { favorite: next } }),
      ),
    ]);
    const ok = results.filter((result) => result.status === 'fulfilled').length;
    const failed = results.length - ok;
    if (ok === 0) {
      showToast('Не удалось изменить избранное', 'alert');
      return;
    }
    const name = targetFiles[0]?.name ?? targetFolders[0]?.name ?? '';
    const base =
      count === 1
        ? next
          ? `«${name}» в избранном`
          : `«${name}» убран из избранного`
        : next
          ? `Добавлено в избранное: ${ok}`
          : `Убрано из избранного: ${ok}`;
    showToast(failed > 0 ? `${base} · ошибок: ${failed}` : base, next ? 'star' : 'info');
  };

  const openMoveModal = (targetFiles: FileItem[], targetFolders: FileFolder[]) => {
    const excludeIds = targetFolders.flatMap((folder) => subtreeFolderIds(folders, folder.id));
    let currentParent: string | null | undefined;
    if (targetFiles.length === 1 && targetFolders.length === 0) {
      currentParent = targetFiles[0]!.folderId ?? null;
    } else if (targetFolders.length === 1 && targetFiles.length === 0) {
      currentParent = targetFolders[0]!.parentId ?? null;
    }
    setModal({
      type: 'move',
      files: targetFiles,
      folders: targetFolders,
      excludeIds,
      currentParent,
    });
  };

  const handleMovePick = async (
    move: Extract<ModalState, { type: 'move' }>,
    target: string | null,
  ) => {
    setModal(null);
    const targetLabel = folderTargetLabel(folders, target);
    let ok = 0;
    let failed = 0;
    let skipped = 0;
    for (const file of move.files) {
      if ((file.folderId ?? null) === target) {
        skipped += 1;
        continue;
      }
      try {
        await mutations.updateFile.mutateAsync({ id: file.id, body: { folderId: target } });
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    for (const folder of move.folders) {
      if ((folder.parentId ?? null) === target) {
        skipped += 1;
        continue;
      }
      try {
        await mutations.updateFolder.mutateAsync({ id: folder.id, body: { parentId: target } });
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    clearSelection();
    if (ok > 0) {
      const total = move.files.length + move.folders.length;
      const base =
        total === 1
          ? move.files.length === 1
            ? `Файл «${move.files[0]!.name}» перемещён в «${targetLabel}»`
            : `Папка «${move.folders[0]!.name}» перемещена в «${targetLabel}»`
          : `Перемещено объектов: ${ok} → «${targetLabel}»`;
      showToast(failed > 0 ? `${base} · ошибок: ${failed}` : base, 'move');
    } else if (failed > 0) {
      showToast('Не удалось переместить выбранные объекты', 'alert');
    } else if (skipped > 0) {
      showToast('Объекты уже в этой папке', 'info');
    }
  };

  const trashFilesConfirm = async (targets: FileItem[]): Promise<string | null> => {
    const result = await runSequential(targets, (file) => mutations.trashFile.mutateAsync(file.id));
    if (result.ok === 0) return mapFilesError(result.firstError, 'Не удалось удалить файл');
    clearSelection();
    const base =
      targets.length === 1
        ? 'Файл перемещён в корзину'
        : `Файлы перемещены в корзину: ${result.ok}`;
    showToast(result.failed > 0 ? `${base} · ошибок: ${result.failed}` : base, 'trash');
    return null;
  };

  const purgeFilesConfirm = async (targets: FileItem[]): Promise<string | null> => {
    const result = await runSequential(targets, (file) => mutations.purgeFile.mutateAsync(file.id));
    if (result.ok === 0)
      return mapFilesError(result.firstError, 'Не удалось удалить файл навсегда');
    clearSelection();
    const base = targets.length === 1 ? 'Файл удалён навсегда' : `Удалено файлов: ${result.ok}`;
    showToast(result.failed > 0 ? `${base} · ошибок: ${result.failed}` : base, 'trash');
    return null;
  };

  const deleteFolderConfirm = async (folder: FileFolder): Promise<string | null> => {
    try {
      const result = await mutations.deleteFolder.mutateAsync(folder.id);
      setSelectedFolders((prev) => {
        const next = new Set(prev);
        next.delete(folder.id);
        return next;
      });
      if (folderId === folder.id) {
        setFolderId(null);
        setLastFolderId(null);
      }
      const base =
        result.movedFiles > 0
          ? `Папка удалена · файлов перемещено в корень: ${result.movedFiles}`
          : 'Папка удалена';
      showToast(base, 'trash');
      return null;
    } catch (error) {
      return mapFilesError(error, 'Не удалось удалить папку');
    }
  };

  const deleteSelectionConfirm = async (
    targetFiles: FileItem[],
    targetFolders: FileFolder[],
  ): Promise<string | null> => {
    let ok = 0;
    let failed = 0;
    for (const file of targetFiles) {
      try {
        await mutations.trashFile.mutateAsync(file.id);
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    for (const folder of targetFolders) {
      try {
        await mutations.deleteFolder.mutateAsync(folder.id);
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    clearSelection();
    if (targetFolders.some((folder) => folder.id === folderId)) {
      setFolderId(null);
      setLastFolderId(null);
    }
    if (ok > 0) {
      showToast(
        failed > 0 ? `Удалено объектов: ${ok} · ошибок: ${failed}` : `Удалено объектов: ${ok}`,
        'trash',
      );
      return null;
    }
    return 'Не удалось удалить выбранные объекты';
  };

  const emptyTrashConfirm = async (): Promise<string | null> => {
    try {
      await mutations.emptyTrash.mutateAsync();
      clearSelection();
      showToast('Корзина очищена', 'trash');
      return null;
    } catch (error) {
      return mapFilesError(error, 'Не удалось очистить корзину');
    }
  };

  const runConfirm = (confirm: ConfirmState): Promise<string | null> => {
    switch (confirm.kind) {
      case 'trash-file':
        return trashFilesConfirm([confirm.file]);
      case 'trash-files':
        return trashFilesConfirm(confirm.files);
      case 'purge-file':
        return purgeFilesConfirm([confirm.file]);
      case 'purge-files':
        return purgeFilesConfirm(confirm.files);
      case 'delete-folder':
        return deleteFolderConfirm(confirm.folder);
      case 'delete-selection':
        return deleteSelectionConfirm(confirm.files, confirm.folders);
      case 'empty-trash':
        return emptyTrashConfirm();
    }
  };

  const createFolder = async (parentId: string | null, rawName: string): Promise<string | null> => {
    try {
      const folder = await mutations.createFolder.mutateAsync({
        name: normalizeEntityName(rawName),
        parentId,
      });
      showToast(`Папка «${folder.name}» создана`, 'folderPlus');
      clearSelection();
      return null;
    } catch (error) {
      return mapFilesError(error, 'Не удалось создать папку');
    }
  };

  const renameFolder = async (folder: FileFolder, rawName: string): Promise<string | null> => {
    try {
      await mutations.updateFolder.mutateAsync({
        id: folder.id,
        body: { name: normalizeEntityName(rawName) },
      });
      showToast('Папка переименована', 'folder');
      return null;
    } catch (error) {
      return mapFilesError(error, 'Не удалось переименовать папку');
    }
  };

  const renameFile = async (file: FileItem, rawName: string): Promise<string | null> => {
    try {
      await mutations.updateFile.mutateAsync({
        id: file.id,
        body: { name: normalizeEntityName(rawName) },
      });
      showToast('Файл переименован', 'pencil');
      return null;
    } catch (error) {
      return mapFilesError(error, 'Не удалось переименовать файл');
    }
  };

  return {
    downloadOne,
    restoreOne,
    restoreMany,
    toggleFavorite,
    openMoveModal,
    handleMovePick,
    runConfirm,
    createFolder,
    renameFolder,
    renameFile,
  };
}
