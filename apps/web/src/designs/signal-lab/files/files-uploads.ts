import { useEffect, useRef, useState } from 'react';
import { fileKindOf, type FileStats } from '@nexter/contracts';
import { mapFileSizeError, mapUploadError, uploadFile } from '@/features/files/files-v2-data';
import { uploadSuccessToast } from './files-copy';
import { formatStorageBytes } from './files-model';
import type { FilesV2UploadRow } from './files-ui';
import type { FilesV2TabId } from './files-model';
import type { ShowToast } from './files-types';

export interface UseFilesUploadsInput {
  tab: FilesV2TabId;
  folderId: string | null;
  searching: boolean;
  resolveLastFolder: () => string | null;
  stats: FileStats | null;
  invalidate: () => void;
  showToast: ShowToast;
}

export interface FilesUploadsController {
  uploads: FilesV2UploadRow[];
  osDragActive: boolean;
  startUploads: (files: File[], targetOverride?: string | null) => Promise<void>;
  retryUpload: (rowId: string) => void;
  dismissUpload: (rowId: string) => void;
}

function nextRowId(): string {
  return `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isOsFileDrag(event: { dataTransfer: DataTransfer | null }): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

export function useFilesUploads({
  tab,
  folderId,
  searching,
  resolveLastFolder,
  stats,
  invalidate,
  showToast,
}: UseFilesUploadsInput): FilesUploadsController {
  const [uploads, setUploads] = useState<FilesV2UploadRow[]>([]);
  const [osDragActive, setOsDragActive] = useState(false);
  const fileMapRef = useRef<Map<string, File>>(new Map());
  const startRef = useRef<(files: File[], targetOverride?: string | null) => Promise<void>>(
    async () => undefined,
  );

  const startUploads = async (inputFiles: File[], targetOverride?: string | null) => {
    if (inputFiles.length === 0) return;
    const targetFolder =
      targetOverride !== undefined
        ? targetOverride
        : tab === 'all' && !searching
          ? folderId
          : resolveLastFolder();
    const used = stats?.totalBytes ?? 0;
    const quota = stats?.quotaBytes ?? 0;
    let free = quota > 0 ? Math.max(0, quota - used) : Number.POSITIVE_INFINITY;
    const newRows: FilesV2UploadRow[] = [];
    const accepted: Array<{ rowId: string; file: File }> = [];

    for (const file of inputFiles) {
      const rowId = nextRowId();
      const name = file.name || 'файл';
      const kind = fileKindOf({ name, mimeType: file.type || '' });
      fileMapRef.current.set(rowId, file);
      const sizeError = mapFileSizeError({ name, size: file.size });
      if (sizeError) {
        newRows.push({
          id: rowId,
          name,
          kind,
          loaded: 0,
          total: file.size,
          progress: 0,
          status: 'error',
          error: sizeError,
        });
        showToast(sizeError, 'alert');
        continue;
      }
      if (file.size > free) {
        const message = `Недостаточно места: свободно ${formatStorageBytes(Number.isFinite(free) ? free : 0)}`;
        newRows.push({
          id: rowId,
          name,
          kind,
          loaded: 0,
          total: file.size,
          progress: 0,
          status: 'error',
          error: message,
        });
        showToast(message, 'alert');
        continue;
      }
      free -= file.size;
      newRows.push({
        id: rowId,
        name,
        kind,
        loaded: 0,
        total: file.size,
        progress: 0,
        status: 'queued',
      });
      accepted.push({ rowId, file });
    }

    setUploads((prev) => [...prev, ...newRows]);
    if (accepted.length === 0) return;

    let successCount = 0;
    let errorCount = 0;
    let lastName = '';
    for (const item of accepted) {
      setUploads((prev) =>
        prev.map((row) =>
          row.id === item.rowId ? { ...row, status: 'uploading', progress: 0 } : row,
        ),
      );
      try {
        await uploadFile({
          file: item.file,
          folderId: targetFolder,
          onProgress: (loaded, total) => {
            const denom = total > 0 ? total : item.file.size;
            const progress = denom > 0 ? Math.min(99, Math.round((loaded / denom) * 100)) : 0;
            setUploads((prev) =>
              prev.map((row) =>
                row.id === item.rowId ? { ...row, loaded, total: denom, progress } : row,
              ),
            );
          },
        });
        successCount += 1;
        lastName = item.file.name || 'файл';
        const finalSize = item.file.size;
        setUploads((prev) =>
          prev.map((row) =>
            row.id === item.rowId
              ? { ...row, status: 'done', progress: 100, loaded: finalSize, total: finalSize }
              : row,
          ),
        );
        window.setTimeout(() => {
          setUploads((prev) => prev.filter((row) => row.id !== item.rowId));
          fileMapRef.current.delete(item.rowId);
        }, 700);
      } catch (error) {
        errorCount += 1;
        const message = mapUploadError(error);
        setUploads((prev) =>
          prev.map((row) =>
            row.id === item.rowId ? { ...row, status: 'error', error: message } : row,
          ),
        );
        showToast(message, 'alert');
      }
    }
    if (successCount > 0) {
      invalidate();
      if (errorCount > 0)
        showToast(`Загружено файлов: ${successCount} · ошибок: ${errorCount}`, 'circleCheck');
      else showToast(uploadSuccessToast(successCount, lastName), 'circleCheck');
    }
  };
  startRef.current = startUploads;

  const retryUpload = (rowId: string) => {
    const file = fileMapRef.current.get(rowId);
    if (!file) return;
    fileMapRef.current.delete(rowId);
    setUploads((prev) => prev.filter((row) => row.id !== rowId));
    void startRef.current([file]);
  };

  const dismissUpload = (rowId: string) => {
    fileMapRef.current.delete(rowId);
    setUploads((prev) => prev.filter((row) => row.id !== rowId));
  };

  useEffect(() => {
    let counter = 0;
    const onEnter = (event: DragEvent) => {
      if (!isOsFileDrag(event)) return;
      event.preventDefault();
      counter += 1;
      setOsDragActive(true);
    };
    const onOver = (event: DragEvent) => {
      if (!isOsFileDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onLeave = (event: DragEvent) => {
      if (!isOsFileDrag(event)) return;
      counter = Math.max(0, counter - 1);
      if (counter === 0) setOsDragActive(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!isOsFileDrag(event)) return;
      event.preventDefault();
      counter = 0;
      setOsDragActive(false);
      const list = event.dataTransfer?.files;
      if (list && list.length > 0) void startRef.current(Array.from(list));
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  return { uploads, osDragActive, startUploads, retryUpload, dismissUpload };
}
