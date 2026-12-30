import type { FileFolder, FileItem } from '@nexter/contracts';
import type { FilesLineIconName } from './files-icons';
import { formatStorageBytes } from './files-model';

export interface ConfirmCopy {
  title: string;
  description: string;
  confirmText: string;
  icon: FilesLineIconName;
}

export function trashFileCopy(file: Pick<FileItem, 'name' | 'sizeBytes'>): ConfirmCopy {
  return {
    title: 'Удалить файл в корзину?',
    description: `«${file.name}» · ${formatStorageBytes(file.sizeBytes)}. Файл можно восстановить из корзины.`,
    confirmText: 'Удалить в корзину',
    icon: 'trash',
  };
}

export function trashFilesCopy(files: readonly Pick<FileItem, 'sizeBytes'>[]): ConfirmCopy {
  const bytes = files.reduce((sum, file) => sum + file.sizeBytes, 0);
  return {
    title: 'Удалить выбранные файлы?',
    description: `Файлов: ${files.length} · ${formatStorageBytes(bytes)}. Все они попадут в корзину.`,
    confirmText: 'Удалить в корзину',
    icon: 'trash',
  };
}

export function purgeFileCopy(file: Pick<FileItem, 'name' | 'sizeBytes'>): ConfirmCopy {
  return {
    title: 'Удалить файл навсегда?',
    description: `«${file.name}» · ${formatStorageBytes(file.sizeBytes)}. Это действие нельзя отменить.`,
    confirmText: 'Удалить навсегда',
    icon: 'trash',
  };
}

export function purgeFilesCopy(files: readonly Pick<FileItem, 'sizeBytes'>[]): ConfirmCopy {
  return {
    title: files.length === 1 ? 'Удалить файл навсегда?' : 'Удалить выбранные файлы навсегда?',
    description: `Файлов: ${files.length}. Это действие нельзя отменить.`,
    confirmText: 'Удалить навсегда',
    icon: 'trash',
  };
}

export function deleteFolderCopy(folder: Pick<FileFolder, 'name'>): ConfirmCopy {
  return {
    title: `Удалить папку «${folder.name}»?`,
    description: 'Файлы и вложенные папки переместятся в корень хранилища — без потери данных.',
    confirmText: 'Удалить папку',
    icon: 'trash',
  };
}

export function deleteSelectionCopy(
  files: readonly Pick<FileItem, 'name'>[],
  folders: readonly Pick<FileFolder, 'name'>[],
): ConfirmCopy {
  const parts: string[] = [];
  if (files.length > 0) parts.push(`Файлов: ${files.length}`);
  if (folders.length > 0) parts.push(`Папок: ${folders.length}`);
  return {
    title: 'Удалить выбранные объекты?',
    description: `${parts.join(' · ')}. Файлы попадут в корзину, папки будут удалены (их файлы переместятся в корень).`,
    confirmText: 'Удалить',
    icon: 'trash',
  };
}

export function emptyTrashCopy(count: number): ConfirmCopy {
  return {
    title: 'Очистить корзину?',
    description: `Будут удалены файлы: ${count}. Это действие нельзя отменить.`,
    confirmText: 'Очистить корзину',
    icon: 'trash',
  };
}

export function moveDialogCopy(
  files: readonly Pick<FileItem, 'name'>[],
  folders: readonly Pick<FileFolder, 'name'>[],
): { title: string; description: string } {
  if (files.length === 1 && folders.length === 0) {
    return {
      title: 'Переместить файл',
      description: `«${files[0]!.name}» · выберите папку назначения`,
    };
  }
  if (folders.length === 1 && files.length === 0) {
    return {
      title: 'Переместить папку',
      description: `«${folders[0]!.name}» · выберите новое место`,
    };
  }
  const parts: string[] = [];
  if (files.length > 0) parts.push(`Файлов: ${files.length}`);
  if (folders.length > 0) parts.push(`Папок: ${folders.length}`);
  return {
    title: 'Переместить выбранные объекты',
    description: parts.join(' · '),
  };
}

export function newFolderDescription(parentLabel: string): string {
  return `Папка появится внутри «${parentLabel}».`;
}

export function uploadSuccessToast(count: number, name: string): string {
  return count === 1 ? `Файл «${name}» загружен` : `Загружено файлов: ${count}`;
}

export function folderDeletedToast(movedFiles: number): string {
  return movedFiles > 0
    ? `Папка удалена · файлов перемещено в корень: ${movedFiles}`
    : 'Папка удалена';
}
