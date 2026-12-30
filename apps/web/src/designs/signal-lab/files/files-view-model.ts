import type { FileFolder, FileItem, FileStats } from '@nexter/contracts';
import {
  FILES_V2_TABS,
  folderBreadcrumbs,
  folderPathLabel,
  pluralFiles,
  pluralFolders,
  type FilesV2TabId,
  type FolderCrumb,
} from './files-model';
import type { FilesV2EmptyKind } from './files-ui';

export interface FilesViewInput {
  tab: FilesV2TabId;
  folderId: string | null;
  query: string;
  folders: readonly FileFolder[];
  files: readonly FileItem[];
  shownFolders: readonly FileFolder[];
  stats: FileStats | null;
}

export interface FilesViewState {
  tabCounts: Record<FilesV2TabId, number>;
  crumbs: FolderCrumb[];
  countLabel: string;
  emptyKind: FilesV2EmptyKind;
  currentFolderName: string | null;
  tabLabel: string;
}

export function buildFilesView({
  tab,
  folderId,
  query,
  folders,
  files,
  shownFolders,
  stats,
}: FilesViewInput): FilesViewState {
  const searching = query.trim().length > 0;
  const tabCounts: Record<FilesV2TabId, number> = {
    all: stats?.folderObjectsCount ?? shownFolders.length + files.length,
    documents: stats?.byGroup.documents.count ?? 0,
    images: stats?.byGroup.images.count ?? 0,
    media: stats?.byGroup.media.count ?? 0,
    archives: stats?.byGroup.archives.count ?? 0,
    other: stats?.byGroup.other.count ?? 0,
    favorites: stats?.favoritesCount ?? 0,
    trash: stats?.trashCount ?? 0,
  };

  let crumbs: FolderCrumb[];
  if (tab === 'favorites') {
    crumbs = [
      { id: null, name: 'Хранилище' },
      { id: null, name: 'Избранное', smart: true },
    ];
  } else if (tab === 'trash') {
    crumbs = [
      { id: null, name: 'Хранилище' },
      { id: null, name: 'Корзина', smart: true },
    ];
  } else {
    const tabDef = FILES_V2_TABS.find((item) => item.id === tab);
    crumbs =
      tab !== 'all' && tabDef
        ? [
            { id: null, name: 'Хранилище' },
            { id: null, name: tabDef.label, smart: true },
          ]
        : folderBreadcrumbs(folders, folderId);
  }

  const countLabel = searching
    ? `найдено ${shownFolders.length + files.length}`
    : [shownFolders.length > 0 ? pluralFolders(shownFolders.length) : '', pluralFiles(files.length)]
        .filter(Boolean)
        .join(' · ');
  const currentFolderName = folderId
    ? (folderPathLabel(folders, folderId).split(' / ').at(-1) ?? null)
    : null;
  const emptyKind: FilesV2EmptyKind = searching
    ? 'search'
    : tab === 'trash'
      ? 'trash'
      : tab === 'favorites'
        ? 'favorites'
        : tab !== 'all'
          ? 'section'
          : 'folder';
  const tabLabel = FILES_V2_TABS.find((item) => item.id === tab)?.label ?? 'Файлы';

  return { tabCounts, crumbs, countLabel, emptyKind, currentFolderName, tabLabel };
}
