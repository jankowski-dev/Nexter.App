import type { FileFolder, FileItem } from '@nexter/contracts';
import type { useFilesActions } from './files-actions';
import { fileContentUrl } from '@/features/files/files-v2-data';
import { canPreviewImage, fileKind } from './files-model';
import type { ModalState, ShowToast } from './files-types';
import type { SelectionAction } from './files-ui';
import type { FilesV2TabId } from './files-model';

export interface UseFilesScreenHandlersInput {
  files: readonly FileItem[];
  selectedFileList: FileItem[];
  selectedFolderList: FileFolder[];
  tab: FilesV2TabId;
  actions: ReturnType<typeof useFilesActions>;
  showToast: ShowToast;
  navigateToFolder: (id: string | null) => void;
  clearSelection: () => void;
  setLightbox: (value: { images: FileItem[]; index: number } | null) => void;
  setPreview: (file: FileItem | null) => void;
  setModal: (modal: ModalState | null) => void;
}

export function useFilesScreenHandlers({
  files,
  selectedFileList,
  selectedFolderList,
  tab,
  actions,
  showToast,
  navigateToFolder,
  clearSelection,
  setLightbox,
  setPreview,
  setModal,
}: UseFilesScreenHandlersInput) {
  const openFile = (file: FileItem) => {
    if (file.deletedAt) {
      showToast('Файл в корзине — восстановите его, чтобы открыть', 'info');
      return;
    }
    const kind = fileKind(file);
    if (kind === 'pdf') {
      const link = document.createElement('a');
      link.href = fileContentUrl(file.id, { inline: true });
      link.target = '_blank';
      link.rel = 'noopener';
      document.body.append(link);
      link.click();
      link.remove();
      showToast(`PDF «${file.name}» открыт в новой вкладке`, 'external');
      return;
    }
    if (kind === 'image' && canPreviewImage(file)) {
      const images = files.filter((item) => fileKind(item) === 'image' && canPreviewImage(item));
      if (!images.some((item) => item.id === file.id)) images.unshift(file);
      setLightbox({
        images,
        index: Math.max(
          0,
          images.findIndex((item) => item.id === file.id),
        ),
      });
      return;
    }
    setPreview(file);
  };

  const requestDeleteSelection = () => {
    const fs = selectedFileList;
    const fd = selectedFolderList;
    if (fs.length + fd.length === 0) return;
    if (tab === 'trash') {
      setModal({
        type: 'confirm',
        confirm:
          fs.length === 1
            ? { kind: 'purge-file', file: fs[0]! }
            : { kind: 'purge-files', files: fs },
      });
      return;
    }
    if (fs.length + fd.length === 1) {
      if (fd.length === 1)
        setModal({ type: 'confirm', confirm: { kind: 'delete-folder', folder: fd[0]! } });
      else setModal({ type: 'confirm', confirm: { kind: 'trash-file', file: fs[0]! } });
      return;
    }
    setModal({ type: 'confirm', confirm: { kind: 'delete-selection', files: fs, folders: fd } });
  };

  const handleSelectionAction = (action: SelectionAction) => {
    const fs = selectedFileList;
    const fd = selectedFolderList;
    if (action === 'clear') clearSelection();
    else if (action === 'open') {
      if (fd.length === 1 && fs.length === 0) navigateToFolder(fd[0]!.id);
      else if (fs.length === 1 && fd.length === 0) openFile(fs[0]!);
    } else if (action === 'download') {
      void (async () => {
        for (const file of fs) await actions.downloadOne(file);
      })();
    } else if (action === 'rename') {
      if (fd.length === 1 && fs.length === 0) setModal({ type: 'rename-folder', folder: fd[0]! });
      else if (fs.length === 1 && fd.length === 0) setModal({ type: 'rename-file', file: fs[0]! });
    } else if (action === 'move') actions.openMoveModal(fs, fd);
    else if (action === 'favorite') void actions.toggleFavorite(fs, fd);
    else if (action === 'delete') requestDeleteSelection();
    else if (action === 'restore') void actions.restoreMany(fs);
    else if (action === 'purge') {
      setModal({
        type: 'confirm',
        confirm:
          fs.length === 1
            ? { kind: 'purge-file', file: fs[0]! }
            : { kind: 'purge-files', files: fs },
      });
    }
  };

  return { openFile, requestDeleteSelection, handleSelectionAction };
}
