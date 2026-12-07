import type { FileItem } from '@nexter/contracts';

export type FileGroup = 'all' | 'documents' | 'images' | 'audio' | 'data' | 'archives' | 'other';

export const fileGroups: ReadonlyArray<{ value: FileGroup; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'documents', label: 'Документы' },
  { value: 'images', label: 'Изображения' },
  { value: 'audio', label: 'Аудио' },
  { value: 'data', label: 'JSON и данные' },
  { value: 'archives', label: 'Архивы' },
  { value: 'other', label: 'Другое' },
];

const ARCHIVE_EXTENSIONS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz']);
const DATA_EXTENSIONS = new Set(['json', 'csv', 'xml', 'yaml', 'yml']);
const DOCUMENT_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'rtf',
  'md',
  'odt',
  'ods',
]);

export function fileGroup(file: Pick<FileItem, 'name' | 'mimeType'>): Exclude<FileGroup, 'all'> {
  const mime = file.mimeType.toLowerCase();
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (mime.startsWith('image/')) return 'images';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/json' || mime === 'text/csv' || mime.includes('xml')) return 'data';
  if (DATA_EXTENSIONS.has(extension)) return 'data';
  if (mime.includes('zip') || mime.includes('rar') || ARCHIVE_EXTENSIONS.has(extension)) {
    return 'archives';
  }
  if (
    mime === 'application/pdf' ||
    mime.includes('word') ||
    mime.includes('excel') ||
    mime.includes('powerpoint') ||
    mime.startsWith('text/') ||
    DOCUMENT_EXTENSIONS.has(extension)
  ) {
    return 'documents';
  }
  return 'other';
}

export function fileGroupCounts(
  files: readonly Pick<FileItem, 'name' | 'mimeType'>[],
): Record<FileGroup, number> {
  const counts: Record<FileGroup, number> = {
    all: files.length,
    documents: 0,
    images: 0,
    audio: 0,
    data: 0,
    archives: 0,
    other: 0,
  };
  for (const file of files) counts[fileGroup(file)] += 1;
  return counts;
}

/** Keeps the extension when shortening a file name for the compact grid cards. */
export function truncateFileName(name: string, maxLength = 20): string {
  if (name.length <= maxLength) return name;
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 && name.length - dot <= 6 ? name.slice(dot) : '';
  const headLength = Math.max(1, maxLength - extension.length - 1);
  return `${name.slice(0, headLength).trimEnd()}…${extension}`;
}
