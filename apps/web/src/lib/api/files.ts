import {
  fileSchema,
  filesResponseSchema,
  type FileCreateRequest,
  type FileItem,
  type FileListQuery,
  type FilesResponse,
} from '@nexter/contracts';
import { ApiError, apiDelete, apiFetch, apiPost, queryString } from './core';

export async function fetchFiles(params: Partial<FileListQuery> = {}): Promise<FilesResponse> {
  return apiFetch(`/api/v1/files${queryString(params)}`, {}, filesResponseSchema);
}

export async function createFile(body: FileCreateRequest): Promise<FileItem> {
  return apiPost('/api/v1/files', body, fileSchema);
}

export async function deleteFile(id: string): Promise<void> {
  await apiDelete(`/api/v1/files/${id}`);
}

export async function downloadFile(file: Pick<FileItem, 'id' | 'name'>): Promise<void> {
  const response = await fetch(`/api/v1/files/${file.id}/content`, {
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
}): Promise<FileItem> {
  const dataUrl = await readBlobAsDataUrl(input.blob);
  return createFile({
    name: input.name,
    mimeType: input.mimeType,
    dataUrl,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId ?? null,
  });
}

export async function saveDataUrlToFiles(input: {
  name: string;
  mimeType: string;
  dataUrl: string;
  sourceKind: FileCreateRequest['sourceKind'];
  sourceId?: string | null;
}): Promise<FileItem> {
  return createFile({
    name: input.name,
    mimeType: input.mimeType,
    dataUrl: input.dataUrl,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId ?? null,
  });
}
