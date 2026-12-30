import type { FileFolder, FileItem } from '@nexter/contracts';
import { fileKind, sortDirectionLabel, type FilesV2Sort } from './files-model';
import type { FilesV2MenuEntry } from './files-menu';

export interface FileMenuActions {
  onOpen: () => void;
  onDownload: () => void;
  onRename: () => void;
  onMove: () => void;
  onToggleFavorite: () => void;
  onTrash: () => void;
  onRestore: () => void;
  onPurge: () => void;
}

export function buildFileMenu(
  file: Pick<FileItem, 'name' | 'mimeType' | 'favorite' | 'deletedAt'>,
  actions: FileMenuActions,
): FilesV2MenuEntry[] {
  if (file.deletedAt) {
    return [
      {
        kind: 'item',
        id: 'restore',
        label: 'Восстановить',
        icon: 'restore',
        onSelect: actions.onRestore,
      },
      { kind: 'separator', id: 'sep-1' },
      {
        kind: 'item',
        id: 'purge',
        label: 'Удалить навсегда',
        icon: 'trash',
        danger: true,
        onSelect: actions.onPurge,
      },
    ];
  }
  const isPdf = fileKind(file) === 'pdf';
  return [
    {
      kind: 'item',
      id: 'open',
      label: isPdf ? 'Открыть в новой вкладке' : 'Открыть',
      icon: isPdf ? 'external' : 'folderOpen',
      onSelect: actions.onOpen,
    },
    {
      kind: 'item',
      id: 'download',
      label: 'Скачать',
      icon: 'download',
      onSelect: actions.onDownload,
    },
    { kind: 'separator', id: 'sep-1' },
    {
      kind: 'item',
      id: 'rename',
      label: 'Переименовать',
      icon: 'pencil',
      onSelect: actions.onRename,
    },
    { kind: 'item', id: 'move', label: 'Переместить в…', icon: 'move', onSelect: actions.onMove },
    {
      kind: 'item',
      id: 'favorite',
      label: file.favorite ? 'Убрать из избранного' : 'В избранное',
      icon: 'star',
      onSelect: actions.onToggleFavorite,
    },
    { kind: 'separator', id: 'sep-2' },
    {
      kind: 'item',
      id: 'delete',
      label: 'Удалить в корзину',
      icon: 'trash',
      danger: true,
      onSelect: actions.onTrash,
    },
  ];
}

export interface FolderMenuActions {
  onOpen: () => void;
  onRename: () => void;
  onMove: () => void;
  onToggleFavorite: () => void;
  onDelete: () => void;
}

export function buildFolderMenu(
  folder: Pick<FileFolder, 'name' | 'favorite'>,
  actions: FolderMenuActions,
): FilesV2MenuEntry[] {
  return [
    { kind: 'item', id: 'open', label: 'Открыть', icon: 'folderOpen', onSelect: actions.onOpen },
    { kind: 'separator', id: 'sep-1' },
    {
      kind: 'item',
      id: 'rename',
      label: 'Переименовать',
      icon: 'pencil',
      onSelect: actions.onRename,
    },
    { kind: 'item', id: 'move', label: 'Переместить в…', icon: 'move', onSelect: actions.onMove },
    {
      kind: 'item',
      id: 'favorite',
      label: folder.favorite ? 'Убрать из избранного' : 'В избранное',
      icon: 'star',
      onSelect: actions.onToggleFavorite,
    },
    { kind: 'separator', id: 'sep-2' },
    {
      kind: 'item',
      id: 'delete',
      label: 'Удалить папку',
      icon: 'trash',
      danger: true,
      onSelect: actions.onDelete,
    },
  ];
}

export interface SortMenuInput {
  sort: FilesV2Sort;
  direction: 'asc' | 'desc';
  onSort: (sort: FilesV2Sort) => void;
  onToggleDirection: () => void;
}

function sortEntries(
  current: FilesV2Sort,
  onSort: (sort: FilesV2Sort) => void,
): FilesV2MenuEntry[] {
  const entries: Array<[FilesV2Sort, string, 'arrowsUpDown' | 'fileText' | 'hardDrive']> = [
    ['updated', 'По изменению', 'arrowsUpDown'],
    ['name', 'По имени', 'fileText'],
    ['size', 'По размеру', 'hardDrive'],
    ['type', 'По типу', 'fileText'],
  ];
  return entries.map(([id, label, icon]) => ({
    kind: 'item',
    id: `sort-${id}`,
    label,
    icon,
    checked: current === id,
    onSelect: () => onSort(id),
  }));
}

export function buildSortMenu(input: SortMenuInput): FilesV2MenuEntry[] {
  const order: Array<[FilesV2Sort, string, 'arrowsUpDown' | 'fileText' | 'hardDrive']> = [
    ['updated', 'По изменению', 'arrowsUpDown'],
    ['name', 'По имени', 'fileText'],
    ['type', 'По типу', 'fileText'],
    ['size', 'По размеру', 'hardDrive'],
  ];
  return [
    { kind: 'heading', id: 'sort-heading', label: 'Сортировка файлов' },
    ...order.map(([id, label, icon]): FilesV2MenuEntry => ({
      kind: 'item',
      id: `sort-${id}`,
      label,
      icon,
      checked: input.sort === id,
      onSelect: () => input.onSort(id),
    })),
    { kind: 'separator', id: 'sort-sep' },
    {
      kind: 'item',
      id: 'sort-dir',
      label: sortDirectionLabel(input.direction),
      icon: 'arrowsUpDown',
      onSelect: input.onToggleDirection,
    },
  ];
}

export interface BackgroundMenuInput extends SortMenuInput {
  hasSelection: boolean;
  onPickFile: () => void;
  onNewFolder: () => void;
  onClearSelection: () => void;
}

export function buildBackgroundMenu(input: BackgroundMenuInput): FilesV2MenuEntry[] {
  const entries: FilesV2MenuEntry[] = [
    {
      kind: 'item',
      id: 'bg-upload',
      label: 'Выбрать файл',
      icon: 'upload',
      onSelect: input.onPickFile,
    },
    {
      kind: 'item',
      id: 'bg-new-folder',
      label: 'Создать папку',
      icon: 'folderPlus',
      onSelect: input.onNewFolder,
    },
  ];
  if (input.hasSelection) {
    entries.push({
      kind: 'item',
      id: 'bg-clear',
      label: 'Снять выделение',
      icon: 'x',
      onSelect: input.onClearSelection,
    });
  }
  entries.push(
    { kind: 'separator', id: 'bg-sep' },
    { kind: 'heading', id: 'bg-sort-heading', label: 'Сортировка' },
    ...sortEntries(input.sort, input.onSort),
    {
      kind: 'item',
      id: 'bg-sort-dir',
      label: sortDirectionLabel(input.direction),
      icon: 'arrowsUpDown',
      onSelect: input.onToggleDirection,
    },
  );
  return entries;
}
