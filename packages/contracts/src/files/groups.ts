/** Files V2 shared classification: 10 visual kinds and 5 tab groups. */

export const FILE_KINDS = [
  'pdf',
  'doc',
  'sheet',
  'text',
  'json',
  'image',
  'audio',
  'video',
  'archive',
  'other',
] as const;

export type FileKind = (typeof FILE_KINDS)[number];

export const FILE_GROUPS = ['documents', 'images', 'media', 'archives', 'other'] as const;

export type FileGroup = (typeof FILE_GROUPS)[number];

export type KnownFileKind = Exclude<FileKind, 'other'>;

/** Extension order also defines the fallback priority when MIME is unknown. */
export const FILE_KIND_EXTENSIONS: Record<KnownFileKind, readonly string[]> = {
  pdf: ['pdf'],
  doc: ['doc', 'docx', 'rtf', 'odt'],
  sheet: ['xlsx', 'xls', 'csv', 'ods'],
  text: ['txt', 'md', 'xml', 'log'],
  json: ['json'],
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif'],
  audio: ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'weba'],
  video: ['mp4', 'mov', 'webm', 'mkv', 'ogv'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
};

export interface FileKindMimeRule {
  kind: KnownFileKind;
  prefixes?: readonly string[];
  exact?: readonly string[];
  includes?: readonly string[];
  suffixes?: readonly string[];
}

/** Ordered MIME rules; the first matching rule wins. */
export const FILE_KIND_MIME_RULES: readonly FileKindMimeRule[] = [
  { kind: 'pdf', exact: ['application/pdf'] },
  { kind: 'image', prefixes: ['image/'] },
  { kind: 'audio', prefixes: ['audio/'] },
  { kind: 'video', prefixes: ['video/'] },
  { kind: 'archive', includes: ['zip', 'rar', '7z', 'tar', 'gzip'] },
  { kind: 'json', exact: ['application/json'], suffixes: ['+json'] },
  {
    kind: 'sheet',
    exact: [
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.oasis.opendocument.spreadsheet',
    ],
  },
  {
    kind: 'doc',
    exact: [
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/rtf',
      'application/vnd.oasis.opendocument.text',
    ],
  },
  { kind: 'text', prefixes: ['text/'] },
];

/** Simple prefix sets per kind (handy for SQL builders). */
export const FILE_KIND_MIME_PREFIXES: Partial<Record<FileKind, readonly string[]>> = {
  pdf: ['application/pdf'],
  doc: [
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/rtf',
    'application/vnd.oasis.opendocument.text',
  ],
  sheet: [
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.oasis.opendocument.spreadsheet',
  ],
  text: ['text/'],
  json: ['application/json'],
  image: ['image/'],
  audio: ['audio/'],
  video: ['video/'],
  archive: [
    'application/zip',
    'application/x-zip',
    'application/x-rar',
    'application/vnd.rar',
    'application/x-7z',
    'application/gzip',
    'application/x-tar',
  ],
};

const EXTENSION_PRIORITY: readonly KnownFileKind[] = [
  'pdf',
  'image',
  'audio',
  'video',
  'archive',
  'json',
  'sheet',
  'doc',
  'text',
];

const KIND_GROUP: Record<FileKind, FileGroup> = {
  pdf: 'documents',
  doc: 'documents',
  sheet: 'documents',
  text: 'documents',
  json: 'documents',
  image: 'images',
  audio: 'media',
  video: 'media',
  archive: 'archives',
  other: 'other',
};

function normalizeMime(mimeType: string | null | undefined): string {
  return (mimeType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(index + 1).toLowerCase() : '';
}

function kindFromMime(mimeType: string | null | undefined): FileKind | null {
  const mime = normalizeMime(mimeType);
  if (!mime) return null;

  for (const rule of FILE_KIND_MIME_RULES) {
    if (rule.exact?.includes(mime)) return rule.kind;
    if (rule.prefixes?.some((prefix) => mime.startsWith(prefix))) return rule.kind;
    if (rule.includes?.some((part) => mime.includes(part))) return rule.kind;
    if (rule.suffixes?.some((suffix) => mime.endsWith(suffix))) return rule.kind;
  }

  return null;
}

function kindFromExtension(extension: string): FileKind | null {
  if (!extension) return null;

  for (const kind of EXTENSION_PRIORITY) {
    if (FILE_KIND_EXTENSIONS[kind].includes(extension)) return kind;
  }

  return null;
}

export function fileKindOf(file: { name: string; mimeType?: string | null }): FileKind {
  return kindFromMime(file.mimeType) ?? kindFromExtension(extensionOf(file.name)) ?? 'other';
}

export function fileGroupOfKind(kind: FileKind): FileGroup {
  return KIND_GROUP[kind];
}

export function fileGroupOf(file: { name: string; mimeType?: string | null }): FileGroup {
  return fileGroupOfKind(fileKindOf(file));
}
