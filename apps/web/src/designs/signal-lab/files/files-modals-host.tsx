import type { FileFolder, FileItem } from '@nexter/contracts';
import {
  deleteFolderCopy,
  deleteSelectionCopy,
  emptyTrashCopy,
  moveDialogCopy,
  newFolderDescription,
  purgeFileCopy,
  purgeFilesCopy,
  trashFileCopy,
  trashFilesCopy,
  type ConfirmCopy,
} from './files-copy';
import {
  folderPathLabel,
  foldersInParent,
  validateFileName,
  validateFolderName,
} from './files-model';
import { FilesV2ConfirmModal, FilesV2MoveDialog, FilesV2PromptModal } from './files-modals';
import type { ConfirmState, ModalState } from './files-types';

export interface FilesModalsHostProps {
  modal: ModalState;
  folders: readonly FileFolder[];
  files: readonly FileItem[];
  trashCount: number;
  onClose: () => void;
  onCreateFolder: (parentId: string | null, name: string) => Promise<string | null>;
  onRenameFolder: (folder: FileFolder, name: string) => Promise<string | null>;
  onRenameFile: (file: FileItem, name: string) => Promise<string | null>;
  onMovePick: (move: Extract<ModalState, { type: 'move' }>, target: string | null) => void;
  onConfirm: (confirm: ConfirmState) => Promise<string | null>;
}

function confirmCopy(confirm: ConfirmState, trashCount: number): ConfirmCopy {
  switch (confirm.kind) {
    case 'trash-file':
      return trashFileCopy(confirm.file);
    case 'trash-files':
      return trashFilesCopy(confirm.files);
    case 'purge-file':
      return purgeFileCopy(confirm.file);
    case 'purge-files':
      return purgeFilesCopy(confirm.files);
    case 'delete-folder':
      return deleteFolderCopy(confirm.folder);
    case 'delete-selection':
      return deleteSelectionCopy(confirm.files, confirm.folders);
    case 'empty-trash':
      return emptyTrashCopy(trashCount);
  }
}

export function FilesModalsHost({
  modal,
  folders,
  files,
  trashCount,
  onClose,
  onCreateFolder,
  onRenameFolder,
  onRenameFile,
  onMovePick,
  onConfirm,
}: FilesModalsHostProps) {
  if (modal.type === 'new-folder') {
    const parentLabel = modal.parentId ? folderPathLabel(folders, modal.parentId) : 'Хранилище';
    return (
      <FilesV2PromptModal
        title="Новая папка"
        description={newFolderDescription(parentLabel)}
        label="Название"
        placeholder="Например, «Документы 2027»"
        icon="folderPlus"
        confirmText="Создать папку"
        maxLength={120}
        validate={(value) => validateFolderName(value, foldersInParent(folders, modal.parentId))}
        onClose={onClose}
        onSubmit={(value) => onCreateFolder(modal.parentId, value)}
      />
    );
  }
  if (modal.type === 'rename-folder') {
    const { folder } = modal;
    const siblings = foldersInParent(folders, folder.parentId ?? null);
    return (
      <FilesV2PromptModal
        title="Переименовать папку"
        label="Название папки"
        initialValue={folder.name}
        icon="folder"
        confirmText="Сохранить"
        maxLength={120}
        validate={(value) => validateFolderName(value, siblings, folder.id)}
        onClose={onClose}
        onSubmit={(value) => onRenameFolder(folder, value)}
      />
    );
  }
  if (modal.type === 'rename-file') {
    const { file } = modal;
    const siblings = files.filter(
      (item) => !item.deletedAt && (item.folderId ?? null) === (file.folderId ?? null),
    );
    return (
      <FilesV2PromptModal
        title="Переименовать файл"
        description="Расширение сохраняется, если вы его не меняете."
        label="Имя файла"
        initialValue={file.name}
        icon="pencil"
        confirmText="Сохранить"
        maxLength={255}
        validate={(value) => validateFileName(value, siblings, file.id)}
        onClose={onClose}
        onSubmit={(value) => onRenameFile(file, value)}
      />
    );
  }
  if (modal.type === 'move') {
    const copy = moveDialogCopy(modal.files, modal.folders);
    return (
      <FilesV2MoveDialog
        title={copy.title}
        description={copy.description}
        folders={folders}
        excludeIds={modal.excludeIds}
        currentParent={modal.currentParent}
        onPick={(target) => onMovePick(modal, target)}
        onClose={onClose}
      />
    );
  }
  const copy = confirmCopy(modal.confirm, trashCount);
  return (
    <FilesV2ConfirmModal {...copy} onConfirm={() => onConfirm(modal.confirm)} onClose={onClose} />
  );
}
