import {
  errorEnvelopeSchema,
  fileFolderDeleteResponseSchema,
  fileFolderSchema,
  fileFoldersResponseSchema,
  fileSchema,
  filesResponseSchema,
  fileStatsSchema,
  fileTrashEmptyResponseSchema,
  type FileCreateRequest,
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
import {
  ApiError,
  apiDelete,
  apiFetch,
  apiPatch,
  apiPost,
  apiUploadJson,
  queryString,
} from './core';

export async function fetchFiles(params: Partial<FileListQuery> = {}): Promise<FilesResponse> {
  return apiFetch(`/api/v1/files${queryString(params)}`, {}, filesResponseSchema);
}

export async function createFile(body: FileCreateRequest): Promise<FileItem> {
  return apiPost('/api/v1/files', body, fileSchema);
}

export async function deleteFile(id: string): Promise<void> {
  await apiDelete(`/api/v1/files/${encodeURIComponent(id)}`);
}

export async function updateFile(id: string, body: FileUpdateRequest): Promise<FileItem> {
  return apiPatch(`/api/v1/files/${encodeURIComponent(id)}`, body, fileSchema);
}

export async function restoreFile(id: string): Promise<FileItem> {
  return apiPost(`/api/v1/files/${encodeURIComponent(id)}/restore`, {}, fileSchema);
}

export async function purgeFile(id: string): Promise<void> {
  await apiDelete(`/api/v1/files/${encodeURIComponent(id)}?purge=true`);
}

export async function emptyFileTrash(): Promise<FileTrashEmptyResponse> {
  return apiPost('/api/v1/files/trash/empty', {}, fileTrashEmptyResponseSchema);
}

export async function fetchFileStats(
  params: { folderId?: string | null } = {},
): Promise<FileStats> {
  const folderId =
    params.folderId === null || params.folderId === 'root' ? 'root' : params.folderId;
  return apiFetch(`/api/v1/files/stats${queryString({ folderId })}`, {}, fileStatsSchema);
}

export async function fetchFileFolders(): Promise<FileFolder[]> {
  const response = await apiFetch('/api/v1/file-folders', {}, fileFoldersResponseSchema);
  return response.data;
}

export async function createFileFolder(body: FileFolderCreateRequest): Promise<FileFolder> {
  return apiPost('/api/v1/file-folders', body, fileFolderSchema);
}

export async function updateFileFolder(
  id: string,
  body: FileFolderUpdateRequest,
): Promise<FileFolder> {
  return apiPatch(`/api/v1/file-folders/${encodeURIComponent(id)}`, body, fileFolderSchema);
}

export async function deleteFileFolder(id: string): Promise<FileFolderDeleteResponse> {
  return apiDelete(
    `/api/v1/file-folders/${encodeURIComponent(id)}`,
    fileFolderDeleteResponseSchema,
  );
}

export async function uploadFileWithProgress(
  body: FileCreateRequest,
  options: {
    onProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<FileItem> {
  return apiUploadJson('/api/v1/files', body, {
    schema: fileSchema,
    onProgress: options.onProgress,
    signal: options.signal,
  });
}

/** Same-origin URL for the file content endpoint; inline mode goes through the server allowlist. */
export function fileContentUrl(id: string, options: { inline?: boolean } = {}): string {
  const base = `/api/v1/files/${encodeURIComponent(id)}/content`;
  return options.inline ? `${base}?disposition=inline` : base;
}

export async function fetchFileInlineText(id: string): Promise<string> {
  const response = await fetch(fileContentUrl(id, { inline: true }), {
    credentials: 'include',
    headers: { Accept: '*/*' },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let payload: unknown;
    try {
      payload = text.length > 0 ? JSON.parse(text) : undefined;
    } catch {
      payload = undefined;
    }
    const parsed = errorEnvelopeSchema.safeParse(payload);
    if (parsed.success) {
      throw new ApiError(
        parsed.data.error.code,
        parsed.data.error.message,
        parsed.data.error.requestId,
        parsed.data.error.details,
      );
    }
    throw new ApiError('FILE_INLINE_FORBIDDEN', 'Предпросмотр недоступен — скачайте файл');
  }

  return response.text();
}

export async function downloadFile(file: Pick<FileItem, 'id' | 'name'>): Promise<void> {
  const response = await fetch(fileContentUrl(file.id), {
    credentials: 'include',
    headers: { Accept: '*/*' },
  });

  if (!response.ok) {
    throw new ApiError('FILE_DOWNLOAD_FAILED', 'Не удалось скачать файл');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(blob);
  });
}

export async function saveBlobToFiles(input: {
  name: string;
  mimeType: string;
  blob: Blob;
  sourceKind: FileCreateRequest['sourceKind'];
  sourceId?: string | null;
  folderId?: string | null;
}): Promise<FileItem> {
  const dataUrl = await readBlobAsDataUrl(input.blob);
  return createFile({
    name: input.name,
    mimeType: input.mimeType,
    dataUrl,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId ?? null,
    ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
  });
}

export async function saveDataUrlToFiles(input: {
  name: string;
  mimeType: string;
  dataUrl: string;
  sourceKind: FileCreateRequest['sourceKind'];
  sourceId?: string | null;
  folderId?: string | null;
}): Promise<FileItem> {
  return createFile({
    name: input.name,
    mimeType: input.mimeType,
    dataUrl: input.dataUrl,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId ?? null,
    ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
  });
}
