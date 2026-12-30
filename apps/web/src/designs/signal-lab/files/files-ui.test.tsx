import { renderToStaticMarkup } from 'react-dom/server';
import type { FileFolder, FileItem } from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import {
  FilesV2EmptyState,
  FilesV2Grid,
  FilesV2Header,
  FilesV2SelectionBar,
  FilesV2Toast,
  FilesV2Toolbar,
  FilesV2UploadList,
} from './files-ui';

const folders: FileFolder[] = [
  {
    id: 'f1',
    name: 'Отчёты',
    parentId: null,
    favorite: false,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
  },
];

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

const counts = {
  all: 3,
  documents: 1,
  images: 1,
  media: 0,
  archives: 0,
  other: 1,
  favorites: 2,
  trash: 0,
};

describe('FilesV2Header', () => {
  it('renders title, real stats line, centered search and single actions', () => {
    const html = renderToStaticMarkup(
      <FilesV2Header
        stats={{
          filesCount: 42,
          foldersCount: 14,
          totalBytes: 2.84 * 1024 ** 3,
          quotaBytes: 5 * 1024 ** 3,
        }}
        tabCounts={counts}
        activeTab="all"
        query=""
        onQueryChange={() => undefined}
        onQueryClear={() => undefined}
        searchInputRef={{ current: null }}
        onTabChange={() => undefined}
        onNewFolder={() => undefined}
        onUpload={() => undefined}
      />,
    );
    expect(html).toContain('<h1>Файлы</h1>');
    expect(html).toContain('data-testid="header-stats"');
    expect(html).toContain('42\u00A0файла · 14\u00A0папок · 2,84\u00A0ГБ из 5\u00A0ГБ');
    expect(html).toContain('aria-label="Поиск по файлам"');
    expect(html).toContain('placeholder="Поиск по файлам"');
    expect(html).toContain('Ctrl K');
    expect(html.match(/data-testid="new-folder-btn"/g)).toHaveLength(1);
    expect(html).toContain('data-testid="upload-btn"');
    expect(html.match(/role="tab"/g)).toHaveLength(8);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toContain('data-vb-tab="all"');
    expect(html).toContain('data-count="3"');
    expect(html).toContain('data-smart-tab="favorites"');
    expect(html).toContain('data-smart-tab="trash"');
    expect(html).toContain('Аудио и видео');
    expect(html).toContain('Корзина');
  });

  it('shows a clear button instead of the shortcut when query is present', () => {
    const html = renderToStaticMarkup(
      <FilesV2Header
        stats={null}
        tabCounts={counts}
        activeTab="documents"
        query="отчёт"
        onQueryChange={() => undefined}
        onQueryClear={() => undefined}
        searchInputRef={{ current: null }}
        onTabChange={() => undefined}
        onNewFolder={() => undefined}
        onUpload={() => undefined}
      />,
    );
    expect(html).toContain('data-search-clear');
    expect(html).not.toContain('<kbd>Ctrl K</kbd>');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('Загрузка…');
  });
});

describe('FilesV2Toolbar', () => {
  it('renders breadcrumbs with drop targets, count, sort and direction', () => {
    const html = renderToStaticMarkup(
      <FilesV2Toolbar
        crumbs={[
          { id: null, name: 'Хранилище' },
          { id: 'f1', name: 'Отчёты' },
          { id: 'f2', name: '2026' },
        ]}
        countLabel="1 папка · 2 файла"
        sort="name"
        direction="asc"
        trash={false}
        onCrumbClick={() => undefined}
        onSortClick={() => undefined}
        onDirectionToggle={() => undefined}
        onEmptyTrash={() => undefined}
      />,
    );
    expect(html).toContain('data-testid="breadcrumb"');
    expect(html).toContain('data-drop-folder="root"');
    expect(html).toContain('data-drop-folder="f1"');
    expect(html).toContain('aria-current="page">2026</span>');
    expect(html).toContain('data-testid="view-count">1 папка · 2 файла');
    expect(html).toContain('data-testid="sort-btn"');
    expect(html).toContain('По имени');
    expect(html).toContain('data-testid="sort-dir"');
    expect(html).toContain('is-asc');
    expect(html).not.toContain('empty-trash-btn');
  });

  it('shows the empty-trash action in trash', () => {
    const html = renderToStaticMarkup(
      <FilesV2Toolbar
        crumbs={[
          { id: null, name: 'Хранилище' },
          { id: null, name: 'Корзина', smart: true },
        ]}
        countLabel="2 файла"
        sort="updated"
        direction="desc"
        trash
        onCrumbClick={() => undefined}
        onSortClick={() => undefined}
        onDirectionToggle={() => undefined}
        onEmptyTrash={() => undefined}
      />,
    );
    expect(html).toContain('data-testid="empty-trash-btn"');
    expect(html).toContain('Очистить');
    expect(html).toContain('По изменению');
  });
});

describe('FilesV2Grid', () => {
  const noop = () => undefined;

  it('renders folder and file tiles without checkboxes, more buttons or stars', () => {
    const html = renderToStaticMarkup(
      <FilesV2Grid
        folders={folders}
        files={[
          file(),
          file({
            id: '22222222-2222-4222-8222-222222222222',
            name: 'photo.png',
            mimeType: 'image/png',
            sizeBytes: 4096,
          }),
        ]}
        selectedFolderIds={new Set(['f1'])}
        selectedFileIds={new Set()}
        previewUrl={(item) =>
          item.name.endsWith('.png') ? `/api/v1/files/${item.id}/content?disposition=inline` : null
        }
        onFolderActivate={noop}
        onFileActivate={noop}
        onFolderOpen={noop}
        onFileOpen={noop}
        onFolderContextMenu={noop}
        onFileContextMenu={noop}
      />,
    );
    expect(html).toContain('data-testid="file-grid"');
    expect(html.match(/data-tile="folder"/g)).toHaveLength(1);
    expect(html.match(/data-tile="file"/g)).toHaveLength(2);
    expect(html).toContain('data-drop-folder="f1"');
    expect(html).toContain('data-folder-style="vb-glass-ref-v3"');
    expect(html).toContain('data-style="vb-flat-v1"');
    expect(html).toContain('vb-photo');
    expect(html).toContain('is-selected');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('role="button"');
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain('data-testid="file-checkbox"');
    expect(html).not.toContain('data-testid="fav-toggle"');
    expect(html).not.toContain('data-testid="file-more"');
    expect(html).not.toContain('vb-star');
    expect(html).not.toContain('vb-more');
  });
});

describe('FilesV2SelectionBar', () => {
  it('renders one unified bar for a single file', () => {
    const html = renderToStaticMarkup(
      <FilesV2SelectionBar
        files={[file()]}
        folders={[]}
        trashView={false}
        onAction={() => undefined}
      />,
    );
    expect(html).toContain('data-testid="selection-bar"');
    expect(html).toContain('data-unified-bar="true"');
    expect(html).toContain('data-sel-count="1"');
    expect(html).toContain('data-testid="bulk-count">1<');
    expect(html).toContain('data-prime-act="open"');
    expect(html).toContain('data-prime-act="download"');
    expect(html).toContain('data-prime-act="rename"');
    expect(html).toContain('data-prime-act="move"');
    expect(html).toContain('data-prime-act="favorite"');
    expect(html).toContain('В избранное');
    expect(html).toContain('data-prime-act="delete"');
    expect(html).toContain('Снять выделение');
    expect(html).not.toContain('data-prime-act="restore"');
  });

  it('renders multi-selection with favorite toggle and trash actions', () => {
    const html = renderToStaticMarkup(
      <FilesV2SelectionBar
        files={[
          file({ favorite: true, deletedAt: '2026-12-30T11:00:00.000Z' }),
          file({
            id: '33333333-3333-4333-8333-333333333333',
            favorite: true,
            deletedAt: '2026-12-30T11:00:00.000Z',
          }),
        ]}
        folders={[]}
        trashView
        onAction={() => undefined}
      />,
    );
    expect(html).toContain('data-sel-count="2"');
    expect(html).toContain('data-prime-act="restore"');
    expect(html).toContain('data-prime-act="purge"');
    expect(html).toContain('Удалить навсегда');
    expect(html).not.toContain('data-prime-act="open"');
    expect(html).not.toContain('data-prime-act="rename"');

    const folderAndFile = renderToStaticMarkup(
      <FilesV2SelectionBar
        files={[file({ favorite: true })]}
        folders={[{ ...folders[0]!, favorite: true }]}
        trashView={false}
        onAction={() => undefined}
      />,
    );
    expect(folderAndFile).toContain('Убрать из избранного');
    expect(folderAndFile).not.toContain('data-prime-act="open"');
    expect(folderAndFile).not.toContain('data-prime-act="download"');
    expect(folderAndFile).not.toContain('data-prime-act="rename"');
  });

  it('renders nothing without selection', () => {
    const html = renderToStaticMarkup(
      <FilesV2SelectionBar files={[]} folders={[]} trashView={false} onAction={() => undefined} />,
    );
    expect(html).toBe('');
  });
});

describe('FilesV2EmptyState', () => {
  it('renders prototype texts for every empty kind', () => {
    const search = renderToStaticMarkup(
      <FilesV2EmptyState kind="search" query="  abc  " onResetSearch={() => undefined} />,
    );
    expect(search).toContain('data-empty-kind="search"');
    expect(search).toContain('Ничего не найдено');
    expect(search).toContain('«abc»');
    expect(search).toContain('Сбросить поиск');

    const trash = renderToStaticMarkup(<FilesV2EmptyState kind="trash" />);
    expect(trash).toContain('data-empty-kind="trash"');
    expect(trash).toContain('Корзина пуста');

    const favorites = renderToStaticMarkup(<FilesV2EmptyState kind="favorites" />);
    expect(favorites).toContain('data-empty-kind="favorites"');
    expect(favorites).toContain('В избранном пока пусто');
    expect(favorites).toContain('контекстное меню');

    const section = renderToStaticMarkup(
      <FilesV2EmptyState kind="section" sectionLabel="Архивы" />,
    );
    expect(section).toContain('data-empty-kind="section"');
    expect(section).toContain('В разделе «Архивы» пока пусто');
    expect(section).toContain('Показать все файлы');

    const folder = renderToStaticMarkup(<FilesV2EmptyState kind="folder" />);
    expect(folder).toContain('data-empty-kind="folder"');
    expect(folder).toContain('В хранилище пока пусто');

    const nested = renderToStaticMarkup(<FilesV2EmptyState kind="folder" folderName="Работа" />);
    expect(nested).toContain('В папке «Работа» пока пусто');
    expect(nested).toContain('Загрузить файл');

    const error = renderToStaticMarkup(
      <FilesV2EmptyState kind="error" errorMessage="Сервер недоступен" />,
    );
    expect(error).toContain('data-empty-kind="error"');
    expect(error).toContain('Не удалось загрузить файлы');
    expect(error).toContain('Сервер недоступен');
    expect(error).toContain('Повторить');
  });
});

describe('FilesV2UploadList and toast', () => {
  it('renders per-file progress and errors', () => {
    const html = renderToStaticMarkup(
      <FilesV2UploadList
        onRetry={() => undefined}
        uploads={[
          {
            id: 'u1',
            name: 'a.txt',
            kind: 'text',
            loaded: 50,
            total: 100,
            progress: 50,
            status: 'uploading',
          },
          {
            id: 'u2',
            name: 'big.bin',
            kind: 'other',
            loaded: 0,
            total: 0,
            progress: 0,
            status: 'error',
            error: 'Файл «big.bin» больше 10 МБ',
          },
        ]}
      />,
    );
    expect(html).toContain('data-testid="upload-list"');
    expect(html).toContain('a.txt');
    expect(html).toContain('50%');
    expect(html).toContain('width:50%');
    expect(html).toContain('data-testid="upload-error"');
    expect(html).toContain('Файл «big.bin» больше 10 МБ');
    expect(html).toContain('Повторить');
  });

  it('renders a status toast', () => {
    const html = renderToStaticMarkup(
      <FilesV2Toast toast={{ id: 1, message: 'Папка создана', icon: 'folderPlus' }} />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="toast"');
    expect(html).toContain('Папка создана');
    expect(renderToStaticMarkup(<FilesV2Toast toast={null} />)).toBe('');
  });
});
