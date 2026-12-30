import {
  FILE_FOLDER_NAME_MAX,
  fileGroupOfKind,
  fileKindOf,
  type FileFolder,
  type FileGroup,
  type FileItem,
  type FileKind,
} from '@nexter/contracts';
import type { FilesLineIconName } from './files-icons';

export type FilesV2TabId =
  'all' | 'documents' | 'images' | 'media' | 'archives' | 'other' | 'favorites' | 'trash';

export type FilesV2Sort = 'updated' | 'name' | 'size' | 'type';

export interface FilesV2TabDef {
  id: FilesV2TabId;
  label: string;
  icon: FilesLineIconName;
  group?: FileGroup;
  smart?: boolean;
}

export const FILES_V2_TABS: readonly FilesV2TabDef[] = [
  { id: 'all', label: 'Все', icon: 'folder' },
  { id: 'documents', label: 'Документы', icon: 'fileText', group: 'documents' },
  { id: 'images', label: 'Изображения', icon: 'image', group: 'images' },
  { id: 'media', label: 'Аудио и видео', icon: 'music', group: 'media' },
  { id: 'archives', label: 'Архивы', icon: 'archive', group: 'archives' },
  { id: 'other', label: 'Другое', icon: 'file', group: 'other' },
  { id: 'favorites', label: 'Избранное', icon: 'star', smart: true },
  { id: 'trash', label: 'Корзина', icon: 'trash', smart: true },
];

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  pdf: 'PDF-документ',
  doc: 'Документ Word',
  sheet: 'Таблица',
  text: 'Текст',
  json: 'JSON',
  image: 'Изображение',
  audio: 'Аудио',
  video: 'Видео',
  archive: 'Архив',
  other: 'Файл',
};

const KIND_LINE_ICONS: Record<FileKind, FilesLineIconName> = {
  pdf: 'fileText',
  doc: 'fileText',
  sheet: 'sheet',
  text: 'fileText',
  json: 'braces',
  image: 'image',
  audio: 'music',
  video: 'video',
  archive: 'archive',
  other: 'file',
};

export function kindLineIcon(kind: FileKind): FilesLineIconName {
  return KIND_LINE_ICONS[kind] ?? 'file';
}

export const FILE_SOURCE_LABELS: Record<FileItem['sourceKind'], string> = {
  upload: 'Загрузка',
  note: 'Из заметки',
  task: 'Из задачи',
  sandbox_report: 'Отчёт песочницы',
  export: 'Экспорт',
};

export function sourceLabel(sourceKind: FileItem['sourceKind']): string {
  return FILE_SOURCE_LABELS[sourceKind] ?? 'Загрузка';
}

export const FILES_V2_SORT_LABELS: Record<FilesV2Sort, string> = {
  updated: 'По изменению',
  name: 'По имени',
  size: 'По размеру',
  type: 'По типу',
};

export const FILES_V2_SORT_OPTIONS: readonly {
  id: FilesV2Sort;
  label: string;
  icon: FilesLineIconName;
}[] = [
  { id: 'updated', label: FILES_V2_SORT_LABELS.updated, icon: 'arrowsUpDown' },
  { id: 'name', label: FILES_V2_SORT_LABELS.name, icon: 'fileText' },
  { id: 'size', label: FILES_V2_SORT_LABELS.size, icon: 'hardDrive' },
  { id: 'type', label: FILES_V2_SORT_LABELS.type, icon: 'fileText' },
];

export function sortDirectionLabel(direction: 'asc' | 'desc'): string {
  return direction === 'desc' ? 'Сначала новые / большие' : 'Сначала старые / маленькие';
}

export function kindLabel(kind: FileKind): string {
  return FILE_KIND_LABELS[kind] ?? FILE_KIND_LABELS.other;
}

export function kindClass(kind: FileKind): string {
  return `k-${kind}`;
}

export function fileKind(file: Pick<FileItem, 'name' | 'mimeType'>): FileKind {
  return fileKindOf(file);
}

export function fileGroup(file: Pick<FileItem, 'name' | 'mimeType'>): FileGroup {
  return fileGroupOfKind(fileKindOf(file));
}

export function pluralRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  const word = abs > 10 && abs < 20 ? many : last === 1 ? one : last > 1 && last < 5 ? few : many;
  return `${count}\u00A0${word}`;
}

export function pluralFiles(count: number): string {
  return pluralRu(count, 'файл', 'файла', 'файлов');
}

export function pluralFolders(count: number): string {
  return pluralRu(count, 'папка', 'папки', 'папок');
}

export function pluralObjects(count: number): string {
  return pluralRu(count, 'объект', 'объекта', 'объектов');
}

export function tabCountLabel(tab: FilesV2TabId, count: number): string {
  return tab === 'all' ? pluralObjects(count) : pluralFiles(count);
}

/** Formats byte counts like the approved prototype: "2,84 ГБ", "512 МБ", "12 КБ", "7 Б". */
export function formatStorageBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const fmt = (value: number, digits: number): string => {
    const text = value.toFixed(digits).replace(/\.0+$/, '').replace('.', ',');
    return text.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  };
  if (safe < 1024) return `${Math.round(safe)}\u00A0Б`;
  if (safe < 1024 * 1024) return `${Math.round(safe / 1024)}\u00A0КБ`;
  if (safe < 1024 * 1024 * 1024) return `${fmt(safe / (1024 * 1024), 1)}\u00A0МБ`;
  return `${fmt(safe / (1024 * 1024 * 1024), 2)}\u00A0ГБ`;
}

const SHORT_MONTHS = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

export function formatFileDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.getDate();
  const month = SHORT_MONTHS[date.getMonth()] ?? '';
  if (date.getFullYear() !== now.getFullYear()) {
    return `${day} ${month} ${date.getFullYear()}`;
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month}, ${hours}:${minutes}`;
}

export interface FolderCrumb {
  id: string | null;
  name: string;
  smart?: boolean;
}

export function sortFolders(folders: readonly FileFolder[]): FileFolder[] {
  return [...folders].sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }));
}

export function foldersInParent(
  folders: readonly FileFolder[],
  parentId: string | null,
): FileFolder[] {
  return folders.filter((folder) => (folder.parentId ?? null) === parentId);
}

export function folderById(
  folders: readonly FileFolder[],
  id: string | null,
): FileFolder | undefined {
  if (!id) return undefined;
  return folders.find((folder) => folder.id === id);
}

export function folderPath(folders: readonly FileFolder[], id: string | null): FileFolder[] {
  const path: FileFolder[] = [];
  let current = folderById(folders, id);
  let guard = 0;
  while (current && guard < 32) {
    path.unshift(current);
    current = folderById(folders, current.parentId ?? null);
    guard += 1;
  }
  return path;
}

export function folderPathLabel(folders: readonly FileFolder[], id: string | null): string {
  if (!id) return 'Хранилище';
  const path = folderPath(folders, id);
  if (path.length === 0) return 'Хранилище';
  return path.map((folder) => folder.name).join(' / ');
}

export function folderBreadcrumbs(
  folders: readonly FileFolder[],
  id: string | null,
): FolderCrumb[] {
  const root: FolderCrumb = { id: null, name: 'Хранилище' };
  return [root, ...folderPath(folders, id).map((folder) => ({ id: folder.id, name: folder.name }))];
}

export function subtreeFolderIds(folders: readonly FileFolder[], id: string): string[] {
  const result: string[] = [id];
  const walk = (parentId: string): void => {
    for (const child of folders) {
      if (child.parentId === parentId) {
        result.push(child.id);
        walk(child.id);
      }
    }
  };
  walk(id);
  return result;
}

export interface FolderTreeNode {
  folder: FileFolder;
  depth: number;
  children: FolderTreeNode[];
}

export function buildFolderTree(folders: readonly FileFolder[]): FolderTreeNode[] {
  const build = (parentId: string | null, depth: number): FolderTreeNode[] =>
    sortFolders(foldersInParent(folders, parentId)).map((folder) => ({
      folder,
      depth,
      children: build(folder.id, depth + 1),
    }));
  return build(null, 0);
}

export function flattenFolderTree(nodes: readonly FolderTreeNode[]): Array<FolderTreeNode> {
  return nodes.flatMap((node) => [node, ...flattenFolderTree(node.children)]);
}

export interface VisibleFoldersInput {
  folders: readonly FileFolder[];
  folderId: string | null;
  tab: FilesV2TabId;
  query: string;
}

export function visibleFolders(input: VisibleFoldersInput): FileFolder[] {
  const q = input.query.trim().toLowerCase();
  const matches = (folder: FileFolder): boolean => {
    if (!q) return true;
    if (folder.name.toLowerCase().includes(q)) return true;
    return folderPathLabel(input.folders, folder.id).toLowerCase().includes(q);
  };

  if (input.tab === 'trash') return [];
  if (input.tab === 'favorites') {
    return sortFolders(input.folders.filter((folder) => folder.favorite && matches(folder)));
  }
  if (input.tab !== 'all') return [];
  if (q) return sortFolders(input.folders.filter(matches));
  return sortFolders(foldersInParent(input.folders, input.folderId));
}

export function sortFilesClient(
  files: readonly FileItem[],
  sort: FilesV2Sort,
  direction: 'asc' | 'desc',
): FileItem[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...files].sort((a, b) => {
    let result = 0;
    if (sort === 'name') result = a.name.localeCompare(b.name, 'ru', { numeric: true });
    else if (sort === 'size') result = a.sizeBytes - b.sizeBytes;
    else if (sort === 'type')
      result = kindLabel(fileKind(a)).localeCompare(kindLabel(fileKind(b)), 'ru');
    else result = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
    if (result === 0) result = a.name.localeCompare(b.name, 'ru', { numeric: true });
    return result * dir;
  });
}

export function folderDropAllowed(
  folders: readonly FileFolder[],
  folderId: string,
  targetId: string | null,
): boolean {
  if (targetId === null) return true;
  return !subtreeFolderIds(folders, folderId).includes(targetId);
}

export function folderTargetLabel(folders: readonly FileFolder[], targetId: string | null): string {
  if (!targetId) return 'Хранилище';
  return folderById(folders, targetId)?.name ?? 'Хранилище';
}

const INLINE_MIME_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
  'image/avif': ['avif'],
  'image/bmp': ['bmp'],
  'audio/mpeg': ['mp3'],
  'audio/mp4': ['m4a'],
  'audio/ogg': ['ogg', 'oga'],
  'audio/wav': ['wav'],
  'audio/webm': ['weba'],
  'audio/aac': ['aac'],
  'audio/flac': ['flac'],
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'video/ogg': ['ogv', 'ogg'],
  'text/plain': ['txt', 'md', 'log'],
  'application/json': ['json'],
  'text/csv': ['csv'],
};

/** Mirrors the server inline allowlist (MIME + extension must match). */
export function canInlinePreview(file: Pick<FileItem, 'name' | 'mimeType'>): boolean {
  const mime = file.mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  const extensions = INLINE_MIME_EXTENSIONS[mime];
  if (!extensions) return false;
  const dot = file.name.lastIndexOf('.');
  const ext = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
  return extensions.includes(ext);
}

export function canPreviewImage(file: Pick<FileItem, 'name' | 'mimeType'>): boolean {
  return fileKindOf(file) === 'image' && canInlinePreview(file);
}

const INVALID_NAME_CHARS = /[\\/:*?"<>|]/;

function stripControlChars(raw: string): string {
  let result = '';
  for (const char of raw) {
    const code = char.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) result += char;
  }
  return result;
}

export function normalizeEntityName(raw: string): string {
  return stripControlChars(raw).trim().replace(/\s+/g, ' ');
}

export function validateFolderName(
  raw: string,
  siblings: readonly { id?: string; name: string }[],
  excludeId?: string,
): string | null {
  const name = normalizeEntityName(raw);
  if (!name) return 'Введите название папки';
  if (name === '.' || name === '..' || INVALID_NAME_CHARS.test(name)) {
    return 'Название содержит недопустимые символы';
  }
  if (name.length > FILE_FOLDER_NAME_MAX) {
    return `Название длиннее ${FILE_FOLDER_NAME_MAX} символов`;
  }
  const lower = name.toLowerCase();
  const taken = siblings.some(
    (sibling) => sibling.id !== excludeId && sibling.name.toLowerCase() === lower,
  );
  if (taken) return 'Папка с таким названием уже есть';
  return null;
}

export function validateFileName(
  raw: string,
  siblings: readonly { id?: string; name: string }[],
  excludeId?: string,
): string | null {
  const name = normalizeEntityName(raw);
  if (!name) return 'Введите имя файла';
  if (name === '.' || name === '..' || INVALID_NAME_CHARS.test(name)) {
    return 'Имя файла содержит недопустимые символы';
  }
  if (name.length > 255) return 'Имя длиннее 255 символов';
  const lower = name.toLowerCase();
  const taken = siblings.some(
    (sibling) => sibling.id !== excludeId && sibling.name.toLowerCase() === lower,
  );
  if (taken) return 'Файл с таким именем уже есть';
  return null;
}

export function hasForbiddenNameChars(raw: string): boolean {
  return INVALID_NAME_CHARS.test(raw);
}
