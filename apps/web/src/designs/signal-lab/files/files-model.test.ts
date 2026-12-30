import type { FileFolder, FileItem } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildFolderTree,
  canInlinePreview,
  canPreviewImage,
  flattenFolderTree,
  folderBreadcrumbs,
  folderDropAllowed,
  folderPath,
  formatFileDate,
  formatStorageBytes,
  FILES_V2_TABS,
  pluralFiles,
  pluralFolders,
  pluralObjects,
  sortFilesClient,
  sortFolders,
  subtreeFolderIds,
  tabCountLabel,
  validateFileName,
  validateFolderName,
  visibleFolders,
} from './files-model';

function folder(
  id: string,
  name: string,
  parentId: string | null = null,
  favorite = false,
): FileFolder {
  return {
    id,
    name,
    parentId,
    favorite,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
  };
}

const FOLDERS: FileFolder[] = [
  folder('f-report', 'Отчёты', 'f-work'),
  folder('f-work', 'Работа'),
  folder('f-archive', 'Архив', null, true),
  folder('f-photo', 'Фото', 'f-work', true),
  folder('f-nested', '2026', 'f-report'),
];

describe('Files V2 tabs', () => {
  it('defines exactly eight tabs with prototype labels', () => {
    expect(FILES_V2_TABS).toHaveLength(8);
    expect(FILES_V2_TABS.map((tab) => tab.label)).toEqual([
      'Все',
      'Документы',
      'Изображения',
      'Аудио и видео',
      'Архивы',
      'Другое',
      'Избранное',
      'Корзина',
    ]);
    expect(FILES_V2_TABS.filter((tab) => tab.smart)).toHaveLength(2);
  });
});

describe('folder tree and navigation helpers', () => {
  it('builds a sorted nested tree and flattens it with depth', () => {
    const tree = buildFolderTree(FOLDERS);
    expect(tree.map((node) => node.folder.name)).toEqual(['Архив', 'Работа']);
    const work = tree[1]!;
    expect(work.children.map((node) => node.folder.name)).toEqual(['Отчёты', 'Фото']);
    expect(work.children[0]!.children[0]!.folder.name).toBe('2026');
    const flat = flattenFolderTree(tree);
    expect(flat.find((node) => node.folder.id === 'f-nested')?.depth).toBe(2);
  });

  it('computes folder paths, breadcrumbs and subtrees', () => {
    expect(folderPath(FOLDERS, 'f-nested').map((item) => item.name)).toEqual([
      'Работа',
      'Отчёты',
      '2026',
    ]);
    expect(folderBreadcrumbs(FOLDERS, 'f-nested')).toEqual([
      { id: null, name: 'Хранилище' },
      { id: 'f-work', name: 'Работа' },
      { id: 'f-report', name: 'Отчёты' },
      { id: 'f-nested', name: '2026' },
    ]);
    expect(subtreeFolderIds(FOLDERS, 'f-work').sort()).toEqual([
      'f-nested',
      'f-photo',
      'f-report',
      'f-work',
    ]);
    expect(folderDropAllowed(FOLDERS, 'f-work', 'f-nested')).toBe(false);
    expect(folderDropAllowed(FOLDERS, 'f-work', 'f-work')).toBe(false);
    expect(folderDropAllowed(FOLDERS, 'f-work', 'f-archive')).toBe(true);
    expect(folderDropAllowed(FOLDERS, 'f-work', null)).toBe(true);
  });

  it('sorts folders by name with numeric order', () => {
    const sorted = sortFolders([
      folder('b', 'Папка 10'),
      folder('a', 'Папка 2'),
      folder('c', 'Архив'),
    ]);
    expect(sorted.map((item) => item.name)).toEqual(['Архив', 'Папка 2', 'Папка 10']);
  });

  it('resolves visible folders per tab and search', () => {
    expect(
      visibleFolders({ folders: FOLDERS, folderId: null, tab: 'all', query: '' }).map(
        (f) => f.name,
      ),
    ).toEqual(['Архив', 'Работа']);
    expect(
      visibleFolders({ folders: FOLDERS, folderId: 'f-work', tab: 'all', query: '' }).map(
        (f) => f.name,
      ),
    ).toEqual(['Отчёты', 'Фото']);
    expect(
      visibleFolders({ folders: FOLDERS, folderId: null, tab: 'all', query: '2026' }).map(
        (f) => f.name,
      ),
    ).toEqual(['2026']);
    expect(
      visibleFolders({ folders: FOLDERS, folderId: null, tab: 'all', query: 'работа' }).map(
        (f) => f.name,
      ),
    ).toEqual(['2026', 'Отчёты', 'Работа', 'Фото']);
    expect(
      visibleFolders({ folders: FOLDERS, folderId: 'f-work', tab: 'favorites', query: '' }).map(
        (f) => f.name,
      ),
    ).toEqual(['Архив', 'Фото']);
    expect(visibleFolders({ folders: FOLDERS, folderId: null, tab: 'trash', query: '' })).toEqual(
      [],
    );
    expect(
      visibleFolders({ folders: FOLDERS, folderId: null, tab: 'documents', query: '' }),
    ).toEqual([]);
  });
});

describe('formatting and pluralisation', () => {
  it('formats byte counts with comma decimals and NBSP', () => {
    expect(formatStorageBytes(0)).toBe('0\u00A0Б');
    expect(formatStorageBytes(512)).toBe('512\u00A0Б');
    expect(formatStorageBytes(12 * 1024)).toBe('12\u00A0КБ');
    expect(formatStorageBytes(1024 * 1024)).toBe('1\u00A0МБ');
    expect(formatStorageBytes(1.5 * 1024 * 1024)).toBe('1,5\u00A0МБ');
    expect(formatStorageBytes(512 * 1024 * 1024)).toBe('512\u00A0МБ');
    expect(formatStorageBytes(2.84 * 1024 ** 3)).toBe('2,84\u00A0ГБ');
  });

  it('pluralises Russian nouns', () => {
    expect(pluralFiles(42)).toBe('42\u00A0файла');
    expect(pluralFolders(14)).toBe('14\u00A0папок');
    expect(pluralObjects(1)).toBe('1\u00A0объект');
    expect(pluralObjects(2)).toBe('2\u00A0объекта');
    expect(pluralObjects(5)).toBe('5\u00A0объектов');
    expect(pluralFiles(11)).toBe('11\u00A0файлов');
    expect(pluralFiles(21)).toBe('21\u00A0файл');
    expect(tabCountLabel('all', 3)).toBe('3\u00A0объекта');
    expect(tabCountLabel('images', 3)).toBe('3\u00A0файла');
  });

  it('formats dates relative to the current year', () => {
    const now = new Date(2026, 11, 31, 12, 0, 0);
    const iso = new Date(2026, 2, 15, 9, 5, 0).toISOString();
    expect(formatFileDate(iso, now)).toBe('15 мар, 09:05');
    const old = new Date(2024, 0, 5, 9, 5, 0).toISOString();
    expect(formatFileDate(old, now)).toBe('5 янв 2024');
    expect(formatFileDate('not-a-date', now)).toBe('');
  });
});

function file(id: string, name: string, mimeType: string, sizeBytes = 10): FileItem {
  return {
    id,
    name,
    mimeType,
    sizeBytes,
    sourceKind: 'upload',
    sourceId: null,
    folderId: null,
    favorite: false,
    deletedAt: null,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
  };
}

describe('name validation', () => {
  it('validates folder names against prototype rules and siblings', () => {
    expect(validateFolderName('   ', [])).toBe('Введите название папки');
    expect(validateFolderName('a/b', [])).toBe('Название содержит недопустимые символы');
    expect(validateFolderName('..', [])).toBe('Название содержит недопустимые символы');
    expect(validateFolderName('x'.repeat(121), [])).toBe('Название длиннее 120 символов');
    expect(validateFolderName('Отчёты', [{ id: 'other', name: 'отчёты' }])).toBe(
      'Папка с таким названием уже есть',
    );
    expect(validateFolderName('  Отчёты  ', [{ id: 'self', name: 'Отчёты' }], 'self')).toBeNull();
  });

  it('validates file names against prototype rules and siblings', () => {
    expect(validateFileName('', [])).toBe('Введите имя файла');
    expect(validateFileName('a:b.txt', [])).toBe('Имя файла содержит недопустимые символы');
    expect(validateFileName('x'.repeat(256), [])).toBe('Имя длиннее 255 символов');
    expect(validateFileName('Report.pdf', [{ id: 'f1', name: 'report.pdf' }], 'f1')).toBeNull();
  });
});

describe('inline preview allowlist', () => {
  it('allows only server-approved MIME + extension pairs', () => {
    expect(canInlinePreview({ name: 'photo.png', mimeType: 'image/png' })).toBe(true);
    expect(canInlinePreview({ name: 'PHOTO.JPG', mimeType: 'image/jpeg' })).toBe(true);
    expect(canInlinePreview({ name: 'doc.pdf', mimeType: 'application/pdf' })).toBe(true);
    expect(canInlinePreview({ name: 'note.txt', mimeType: 'text/plain' })).toBe(true);
    expect(canInlinePreview({ name: 'data.json', mimeType: 'application/json' })).toBe(true);
    expect(canInlinePreview({ name: 'song.mp3', mimeType: 'audio/mpeg' })).toBe(true);
    expect(canInlinePreview({ name: 'clip.mp4', mimeType: 'video/mp4' })).toBe(true);
    expect(canInlinePreview({ name: 'logo.svg', mimeType: 'image/svg+xml' })).toBe(false);
    expect(canInlinePreview({ name: 'page.html', mimeType: 'text/html' })).toBe(false);
    expect(canInlinePreview({ name: 'report.docx', mimeType: 'application/msword' })).toBe(false);
    expect(canInlinePreview({ name: 'photo.png', mimeType: 'image/jpeg' })).toBe(false);
    expect(canPreviewImage({ name: 'shot.webp', mimeType: 'image/webp' })).toBe(true);
    expect(canPreviewImage({ name: 'logo.svg', mimeType: 'image/svg+xml' })).toBe(false);
  });
});

describe('client sort helper', () => {
  it('sorts files by name/size/type/updated with direction', () => {
    const list = [
      file('1', 'b.pdf', 'application/pdf', 30),
      file('2', 'a.png', 'image/png', 10),
      file('3', 'c.txt', 'text/plain', 20),
    ];
    expect(sortFilesClient(list, 'size', 'asc').map((item) => item.name)).toEqual([
      'a.png',
      'c.txt',
      'b.pdf',
    ]);
    expect(sortFilesClient(list, 'name', 'desc').map((item) => item.name)).toEqual([
      'c.txt',
      'b.pdf',
      'a.png',
    ]);
    expect(sortFilesClient(list, 'type', 'asc').map((item) => item.name)).toEqual([
      'a.png',
      'c.txt',
      'b.pdf',
    ]);
  });
});
