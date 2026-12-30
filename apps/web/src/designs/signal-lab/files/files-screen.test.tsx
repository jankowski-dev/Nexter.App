import type { FileFolder, FileItem } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import {
  deleteFolderCopy,
  deleteSelectionCopy,
  emptyTrashCopy,
  folderDeletedToast,
  moveDialogCopy,
  newFolderDescription,
  purgeFileCopy,
  trashFileCopy,
  uploadSuccessToast,
} from './files-copy';
import {
  buildBackgroundMenu,
  buildFileMenu,
  buildFolderMenu,
  buildSortMenu,
  type FileMenuActions,
  type FolderMenuActions,
} from './files-menu-builders';
import { buildFilesView } from './files-view-model';

const folder: FileFolder = {
  id: 'f1',
  name: 'Работа',
  parentId: null,
  favorite: true,
  createdAt: '2026-12-30T10:00:00.000Z',
  updatedAt: '2026-12-30T10:00:00.000Z',
};

function file(overrides: Partial<FileItem> = {}): FileItem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    sourceKind: 'upload',
    sourceId: null,
    folderId: null,
    favorite: false,
    deletedAt: null,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

const noop = () => undefined;
const fileActions: FileMenuActions = {
  onOpen: noop,
  onDownload: noop,
  onRename: noop,
  onMove: noop,
  onToggleFavorite: noop,
  onTrash: noop,
  onRestore: noop,
  onPurge: noop,
};
const folderActions: FolderMenuActions = {
  onOpen: noop,
  onRename: noop,
  onMove: noop,
  onToggleFavorite: noop,
  onDelete: noop,
};

function labels(entries: ReturnType<typeof buildFileMenu>): string[] {
  return entries.map((entry) =>
    entry.kind === 'item'
      ? `${entry.label}${entry.checked ? '*' : ''}`
      : entry.kind === 'heading'
        ? `#${entry.label}`
        : '---',
  );
}

describe('screen menu builders', () => {
  it('builds the file context menu for active and trashed files', () => {
    const active = buildFileMenu(file(), fileActions);
    expect(labels(active)).toEqual([
      'Открыть в новой вкладке',
      'Скачать',
      '---',
      'Переименовать',
      'Переместить в…',
      'В избранное',
      '---',
      'Удалить в корзину',
    ]);
    const regular = buildFileMenu(
      file({ name: 'note.txt', mimeType: 'text/plain', favorite: true }),
      fileActions,
    );
    expect(labels(regular)[0]).toBe('Открыть');
    expect(labels(regular)).toContain('Убрать из избранного');
    const fresh = buildFileMenu(file({ name: 'photo.png', mimeType: 'image/png' }), fileActions);
    expect(regular).not.toBe(active);
    expect(labels(fresh)[0]).toBe('Открыть');

    const trashed = buildFileMenu(file({ deletedAt: '2026-12-30T11:00:00.000Z' }), fileActions);
    expect(labels(trashed)).toEqual(['Восстановить', '---', 'Удалить навсегда']);
  });

  it('builds the folder context menu with favorite toggle', () => {
    expect(labels(buildFolderMenu(folder, folderActions))).toEqual([
      'Открыть',
      '---',
      'Переименовать',
      'Переместить в…',
      'Убрать из избранного',
      '---',
      'Удалить папку',
    ]);
    expect(labels(buildFolderMenu({ ...folder, favorite: false }, folderActions))).toContain(
      'В избранное',
    );
  });

  it('builds sort and background menus with checked sort options', () => {
    const sort = labels(
      buildSortMenu({ sort: 'name', direction: 'desc', onSort: noop, onToggleDirection: noop }),
    );
    expect(sort).toEqual([
      '#Сортировка файлов',
      'По изменению',
      'По имени*',
      'По типу',
      'По размеру',
      '---',
      'Сначала новые / большие',
    ]);

    const background = labels(
      buildBackgroundMenu({
        sort: 'size',
        direction: 'asc',
        hasSelection: false,
        onSort: noop,
        onToggleDirection: noop,
        onPickFile: noop,
        onNewFolder: noop,
        onClearSelection: noop,
      }),
    );
    expect(background).toEqual([
      'Выбрать файл',
      'Создать папку',
      '---',
      '#Сортировка',
      'По изменению',
      'По имени',
      'По размеру*',
      'По типу',
      'Сначала старые / маленькие',
    ]);
    const withSelection = labels(
      buildBackgroundMenu({
        sort: 'updated',
        direction: 'desc',
        hasSelection: true,
        onSort: noop,
        onToggleDirection: noop,
        onPickFile: noop,
        onNewFolder: noop,
        onClearSelection: noop,
      }),
    );
    expect(withSelection).toContain('Снять выделение');
    expect(withSelection).toContain('По изменению*');
  });
});

describe('screen copy', () => {
  it('formats confirm and move dialog copy from the prototype', () => {
    expect(trashFileCopy(file({ name: 'a.txt', sizeBytes: 2048 }))).toEqual({
      title: 'Удалить файл в корзину?',
      description: '«a.txt» · 2\u00A0КБ. Файл можно восстановить из корзины.',
      confirmText: 'Удалить в корзину',
      icon: 'trash',
    });
    expect(purgeFileCopy(file({ name: 'a.txt' })).title).toBe('Удалить файл навсегда?');
    const folderCopy = deleteFolderCopy(folder);
    expect(folderCopy.title).toBe('Удалить папку «Работа»?');
    expect(folderCopy.description).toBe(
      'Файлы и вложенные папки переместятся в корень хранилища — без потери данных.',
    );
    expect(deleteSelectionCopy([file()], [folder]).description).toContain('Файлов: 1 · Папок: 1');
    expect(emptyTrashCopy(3).description).toBe(
      'Будут удалены файлы: 3. Это действие нельзя отменить.',
    );
    expect(moveDialogCopy([file({ name: 'a.txt' })], [])).toEqual({
      title: 'Переместить файл',
      description: '«a.txt» · выберите папку назначения',
    });
    expect(moveDialogCopy([], [folder]).title).toBe('Переместить папку');
    expect(moveDialogCopy([file()], [folder]).title).toBe('Переместить выбранные объекты');
    expect(newFolderDescription('Работа / Отчёты')).toBe(
      'Папка появится внутри «Работа / Отчёты».',
    );
    expect(folderDeletedToast(0)).toBe('Папка удалена');
    expect(folderDeletedToast(4)).toBe('Папка удалена · файлов перемещено в корень: 4');
    expect(uploadSuccessToast(1, 'a.txt')).toBe('Файл «a.txt» загружен');
    expect(uploadSuccessToast(2, 'a.txt')).toBe('Загружено файлов: 2');
  });
});

describe('buildFilesView', () => {
  const stats = {
    filesCount: 10,
    foldersCount: 4,
    favoritesCount: 3,
    trashCount: 2,
    totalBytes: 1000,
    quotaBytes: 2048,
    folderObjectsCount: 5,
    byGroup: {
      documents: { count: 4, bytes: 100 },
      images: { count: 2, bytes: 100 },
      media: { count: 1, bytes: 100 },
      archives: { count: 1, bytes: 100 },
      other: { count: 2, bytes: 100 },
    },
  };

  it('derives tab counts, breadcrumbs and counters for the folder view', () => {
    const view = buildFilesView({
      tab: 'all',
      folderId: 'f1',
      query: '',
      folders: [folder, { ...folder, id: 'f2', name: 'Отчёты', parentId: 'f1' }],
      files: [file()],
      shownFolders: [{ ...folder, id: 'f2', name: 'Отчёты', parentId: 'f1' }],
      stats,
    });
    expect(view.tabCounts).toEqual({
      all: 5,
      documents: 4,
      images: 2,
      media: 1,
      archives: 1,
      other: 2,
      favorites: 3,
      trash: 2,
    });
    expect(view.crumbs).toEqual([
      { id: null, name: 'Хранилище' },
      { id: 'f1', name: 'Работа' },
    ]);
    expect(view.countLabel).toBe('1\u00A0папка · 1\u00A0файл');
    expect(view.emptyKind).toBe('folder');
    expect(view.currentFolderName).toBe('Работа');
  });

  it('uses global smart breadcrumbs and empty kinds', () => {
    const favorites = buildFilesView({
      tab: 'favorites',
      folderId: null,
      query: '',
      folders: [],
      files: [],
      shownFolders: [],
      stats: null,
    });
    expect(favorites.crumbs).toEqual([
      { id: null, name: 'Хранилище' },
      { id: null, name: 'Избранное', smart: true },
    ]);
    expect(favorites.emptyKind).toBe('favorites');
    expect(favorites.countLabel).toBe('0\u00A0файлов');

    const section = buildFilesView({
      tab: 'documents',
      folderId: null,
      query: '',
      folders: [],
      files: [],
      shownFolders: [],
      stats,
    });
    expect(section.crumbs[1]).toEqual({ id: null, name: 'Документы', smart: true });
    expect(section.emptyKind).toBe('section');
    expect(section.tabLabel).toBe('Документы');

    const search = buildFilesView({
      tab: 'all',
      folderId: null,
      query: 'abc',
      folders: [],
      files: [],
      shownFolders: [],
      stats,
    });
    expect(search.emptyKind).toBe('search');
    expect(search.countLabel).toBe('найдено 0');
  });
});
