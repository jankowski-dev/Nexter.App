import { toRussianError } from '@/lib/error-messages';
import {
  ApiError,
  createFileFolder,
  deleteFile,
  deleteFileFolder,
  emptyFileTrash,
  fetchFileFolders,
  fetchFiles,
  fetchFileStats,
  purgeFile,
  restoreFile,
  updateFile,
  updateFileFolder,
  uploadFileWithProgress,
} from '@/lib/api';
import {
  FILE_MAX_BYTES,
  fileQuotaExceededDetailsSchema,
  type FileFolder,
  type FileFolderCreateRequest,
  type FileFolderDeleteResponse,
  type FileFolderUpdateRequest,
  type FileItem,
  type FileListQuery,
  type FilesResponse,
  type FileStats,
  type FileTrashEmptyResponse,
  type FileUpdateRequest,
} from '@nexter/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export { ApiError, downloadFile, fetchFileInlineText, fileContentUrl } from '@/lib/api';

export type FilesV2Tab =
  'all' | 'documents' | 'images' | 'media' | 'archives' | 'other' | 'favorites' | 'trash';

export type FilesV2Sort = 'updated' | 'name' | 'size' | 'type';

export interface FilesV2QueryState {
  tab: FilesV2Tab;
  folderId: string | null;
  query: string;
  sort: FilesV2Sort;
  direction: 'asc' | 'desc';
}

export const filesV2Keys = {
  all: ['files-v2'] as const,
  folders: () => [...filesV2Keys.all, 'folders'] as const,
  stats: (folderId: string | null) => [...filesV2Keys.all, 'stats', folderId] as const,
  list: (params: FileListQuery) => [...filesV2Keys.all, 'list', params] as const,
};

function formatStorageBytes(bytes: number): string {
  const fmt = (value: number, digits: number): string => {
    const text = value.toFixed(digits).replace(/\.0+$/, '').replace('.', ',');
    return text.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  };
  if (bytes < 1024) return `${Math.round(bytes)}\u00A0Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}\u00A0КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${fmt(bytes / (1024 * 1024), 1)}\u00A0МБ`;
  return `${fmt(bytes / (1024 * 1024 * 1024), 2)}\u00A0ГБ`;
}

/**
 * Builds the server list query for the active tab. Type/favorites/trash tabs
 * are global sections; "All" with a search runs across the whole active store.
 */
export function toFilesListQuery(state: FilesV2QueryState): FileListQuery {
  const search = state.query.trim();
  const params: FileListQuery = {
    sort: state.sort,
    direction: state.direction,
    limit: 200,
  };
  if (search) params.search = search;

  if (state.tab === 'all') {
    if (!search) params.folderId = state.folderId ?? 'root';
  } else if (state.tab === 'favorites') {
    params.favorite = true;
  } else if (state.tab === 'trash') {
    params.trashed = true;
  } else {
    params.group = state.tab;
  }

  return params;
}

export function mapUploadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'FILES_QUOTA_EXCEEDED') {
      const parsed = fileQuotaExceededDetailsSchema.safeParse(error.details);
      if (parsed.success) {
        return `Недостаточно места: занято ${formatStorageBytes(
          parsed.data.usedBytes,
        )} из ${formatStorageBytes(parsed.data.quotaBytes)}`;
      }
      return error.message || 'Недостаточно места в хранилище';
    }
    if (error.code === 'FILE_TOO_LARGE') return 'Файл больше 10 МБ';
    if (error.code === 'FILE_EMPTY') return 'Файл пустой';
    if (error.code === 'NETWORK_ERROR') return 'Нет соединения с сервером';
    if (error.code === 'ABORTED') return 'Загрузка отменена';
    if (error.code === 'FILE_NAME_INVALID') return 'Недопустимое имя файла';
    if (error.code === 'FILE_NAME_REQUIRED') return 'Введите имя файла';
    return toRussianError(error, error.message || 'Не удалось загрузить файл');
  }
  return 'Не удалось загрузить файл';
}

export function mapFilesError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'FOLDER_NAME_TAKEN':
        return 'Папка с таким названием уже есть';
      case 'FOLDER_NAME_REQUIRED':
        return 'Введите название папки';
      case 'FOLDER_NAME_INVALID':
        return 'Название содержит недопустимые символы';
      case 'FILE_NAME_TAKEN':
        return 'Файл с таким именем уже есть';
      case 'FILE_NAME_REQUIRED':
        return 'Введите имя файла';
      case 'FILE_NAME_INVALID':
        return 'Имя файла содержит недопустимые символы';
      case 'FOLDER_CYCLE':
        return 'Папку нельзя переместить внутрь себя';
      case 'FOLDER_DEPTH_EXCEEDED':
        return 'Достигнута максимальная вложенность папок (10)';
      case 'FILE_TRASHED':
        return 'Файл в корзине — сначала восстановите его';
      case 'FOLDER_NOT_FOUND':
        return 'Папка не найдена';
      case 'NOT_FOUND':
        return 'Файл или папка не найдены';
      case 'NETWORK_ERROR':
        return 'Нет соединения с сервером';
      case 'RATE_LIMITED':
        return 'Слишком много операций подряд. Подождите и попробуйте снова.';
      default:
        return toRussianError(error, error.message || fallback);
    }
  }
  return fallback;
}

export function mapInlineError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'FILE_INLINE_FORBIDDEN') {
      return 'Предпросмотр недоступен — скачайте файл';
    }
    if (error.code === 'NETWORK_ERROR') return 'Нет соединения с сервером';
    return toRussianError(error, 'Не удалось открыть файл');
  }
  return 'Не удалось открыть файл';
}

export function mapFileSizeError(file: Pick<File, 'name' | 'size'>): string | null {
  if (file.size > FILE_MAX_BYTES) return `Файл «${file.name}» больше 10 МБ`;
  return null;
}

export function useFilesV2Folders() {
  return useQuery<FileFolder[]>({
    queryKey: filesV2Keys.folders(),
    queryFn: fetchFileFolders,
  });
}

export function useFilesV2Stats(folderId: string | null) {
  return useQuery<FileStats>({
    queryKey: filesV2Keys.stats(folderId),
    queryFn: () => fetchFileStats({ folderId }),
  });
}

export function useFilesV2Files(params: FileListQuery) {
  return useQuery<FilesResponse>({
    queryKey: filesV2Keys.list(params),
    queryFn: () => fetchFiles(params),
    placeholderData: keepPreviousData,
  });
}

function useFilesV2Invalidate() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: filesV2Keys.all });
    void queryClient.invalidateQueries({ queryKey: ['files'] });
  };
}

export function useFilesV2Mutations() {
  const invalidate = useFilesV2Invalidate();

  const createFolder = useMutation<FileFolder, Error, FileFolderCreateRequest>({
    mutationFn: createFileFolder,
    onSettled: invalidate,
  });
  const updateFolder = useMutation<
    FileFolder,
    Error,
    { id: string; body: FileFolderUpdateRequest }
  >({
    mutationFn: ({ id, body }) => updateFileFolder(id, body),
    onSettled: invalidate,
  });
  const deleteFolder = useMutation<FileFolderDeleteResponse, Error, string>({
    mutationFn: deleteFileFolder,
    onSettled: invalidate,
  });
  const updateFileMutation = useMutation<FileItem, Error, { id: string; body: FileUpdateRequest }>({
    mutationFn: ({ id, body }) => updateFile(id, body),
    onSettled: invalidate,
  });
  const trashFile = useMutation<void, Error, string>({
    mutationFn: deleteFile,
    onSettled: invalidate,
  });
  const restoreFileMutation = useMutation<FileItem, Error, string>({
    mutationFn: restoreFile,
    onSettled: invalidate,
  });
  const purgeFileMutation = useMutation<void, Error, string>({
    mutationFn: purgeFile,
    onSettled: invalidate,
  });
  const emptyTrash = useMutation<FileTrashEmptyResponse, Error, void>({
    mutationFn: emptyFileTrash,
    onSettled: invalidate,
  });

  return {
    createFolder,
    updateFolder,
    deleteFolder,
    updateFile: updateFileMutation,
    trashFile,
    restoreFile: restoreFileMutation,
    purgeFile: purgeFileMutation,
    emptyTrash,
    invalidate,
  };
}

export interface UploadFileInput {
  file: File;
  folderId: string | null;
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

/** Uploads one file as base64 JSON with real XHR progress (sequential queue lives in the screen). */
export async function uploadFile(input: UploadFileInput): Promise<FileItem> {
  const dataUrl = await readFileAsDataUrl(input.file);
  const name = input.file.name.trim() || 'файл';
  return uploadFileWithProgress(
    {
      name,
      mimeType: input.file.type || 'application/octet-stream',
      dataUrl,
      sourceKind: 'upload',
      folderId: input.folderId ?? null,
    },
    { onProgress: input.onProgress, signal: input.signal },
  );
}
