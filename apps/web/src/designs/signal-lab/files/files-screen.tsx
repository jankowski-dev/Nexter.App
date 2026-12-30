import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FileFolder, FileItem } from '@nexter/contracts';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { DesignScreenProps } from '../../contract';
import {
  fetchFileInlineText,
  fileContentUrl,
  mapFilesError,
  toFilesListQuery,
  useFilesV2Files,
  useFilesV2Folders,
  useFilesV2Mutations,
  useFilesV2Stats,
} from '@/features/files/files-v2-data';
import { useFilesActions } from './files-actions';
import { useFilesScreenHandlers } from './files-screen-handlers';
import { useFilesDnd } from './files-dnd';
import { FilesLineIcon, type FilesLineIconName } from './files-icons';
import { Lightbox, QuickPreview } from './files-lightbox';
import { FilesV2ContextMenu } from './files-menu';
import {
  buildBackgroundMenu,
  buildFileMenu,
  buildFolderMenu,
  buildSortMenu,
} from './files-menu-builders';
import { FilesModalsHost } from './files-modals-host';
import {
  canPreviewImage,
  folderPathLabel,
  visibleFolders,
  type FilesV2Sort,
  type FilesV2TabId,
} from './files-model';
import { applyTileSelection } from './files-selection';
import type { ConfirmState, MenuState, ModalState, SelectionAnchor } from './files-types';
import {
  FilesV2EmptyState,
  FilesV2Grid,
  FilesV2Header,
  FilesV2SelectionBar,
  FilesV2Toast,
  FilesV2Toolbar,
  FilesV2UploadList,
  type FilesV2ToastData,
} from './files-ui';
import { useFilesUploads } from './files-uploads';
import { buildFilesView } from './files-view-model';

const EMPTY_FOLDERS: FileFolder[] = [];
const EMPTY_FILES: FileItem[] = [];
const EMPTY_SET: ReadonlySet<string> = new Set();

export function SignalLabFilesScreen({ screenId: _screenId }: DesignScreenProps) {
  const mutations = useFilesV2Mutations();
  const [folderId, setFolderId] = useState<string | null>(null);
  const [lastFolderId, setLastFolderId] = useState<string | null>(null);
  const [tab, setTab] = useState<FilesV2TabId>('all');
  const [queryInput, setQueryInput] = useState('');
  const query = useDebouncedValue(queryInput, 200);
  const [sort, setSort] = useState<FilesV2Sort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [selectedFolders, setSelectedFolders] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<SelectionAnchor>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [lightbox, setLightbox] = useState<{ images: FileItem[]; index: number } | null>(null);
  const [preview, setPreview] = useState<FileItem | null>(null);
  const [toast, setToast] = useState<FilesV2ToastData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, icon?: FilesLineIconName) => {
    setToast({ id: Date.now(), message, icon });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const foldersQuery = useFilesV2Folders();
  const folders = foldersQuery.data ?? EMPTY_FOLDERS;
  const resolveLastFolder = useCallback(
    () =>
      lastFolderId && folders.some((folder) => folder.id === lastFolderId) ? lastFolderId : null,
    [lastFolderId, folders],
  );
  const statsFolderId = tab === 'all' ? folderId : resolveLastFolder();
  const statsQuery = useFilesV2Stats(statsFolderId);
  const stats = statsQuery.data ?? null;
  const searching = query.trim().length > 0;
  const listParams = useMemo(
    () => toFilesListQuery({ tab, folderId, query, sort, direction }),
    [tab, folderId, query, sort, direction],
  );
  const filesQuery = useFilesV2Files(listParams);
  const files = filesQuery.data?.data ?? EMPTY_FILES;
  const shownFolders = useMemo(
    () => visibleFolders({ folders, folderId, tab, query }),
    [folders, folderId, tab, query],
  );
  const bodyTargetFolder = tab === 'all' && !searching ? folderId : resolveLastFolder();

  useEffect(() => {
    if (!foldersQuery.isSuccess) return;
    if (folderId && !folders.some((folder) => folder.id === folderId)) setFolderId(null);
    if (lastFolderId && !folders.some((folder) => folder.id === lastFolderId))
      setLastFolderId(null);
  }, [foldersQuery.isSuccess, folders, folderId, lastFolderId]);

  const clearSelection = useCallback(() => {
    setSelectedFiles((prev) => (prev.size === 0 ? prev : new Set()));
    setSelectedFolders((prev) => (prev.size === 0 ? prev : new Set()));
    setAnchor(null);
  }, []);

  useEffect(() => {
    setSelectedFiles((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(files.map((file) => file.id));
      const next = [...prev].filter((id) => valid.has(id));
      return next.length === prev.size ? prev : new Set(next);
    });
    setSelectedFolders((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(shownFolders.map((folder) => folder.id));
      const next = [...prev].filter((id) => valid.has(id));
      return next.length === prev.size ? prev : new Set(next);
    });
  }, [files, shownFolders]);

  useEffect(() => {
    clearSelection();
  }, [tab, folderId, query, clearSelection]);

  const selectedFileList = useMemo(
    () => files.filter((file) => selectedFiles.has(file.id)),
    [files, selectedFiles],
  );
  const selectedFolderList = useMemo(
    () => shownFolders.filter((folder) => selectedFolders.has(folder.id)),
    [shownFolders, selectedFolders],
  );
  const hasSelection = selectedFileList.length + selectedFolderList.length > 0;

  const navigateToFolder = (nextFolderId: string | null) => {
    setMenu(null);
    setTab('all');
    setQueryInput('');
    setFolderId(nextFolderId);
    setLastFolderId(nextFolderId);
    clearSelection();
  };

  const switchTab = (next: FilesV2TabId) => {
    if (next === tab) return;
    setMenu(null);
    setQueryInput('');
    clearSelection();
    const wasSmart = tab === 'favorites' || tab === 'trash';
    const nextSmart = next === 'favorites' || next === 'trash';
    if (!wasSmart && nextSmart) setLastFolderId(folderId);
    if (wasSmart && !nextSmart) setFolderId(resolveLastFolder());
    setTab(next);
  };

  const activateTile = (
    kind: 'file' | 'folder',
    id: string,
    mods: { ctrl: boolean; shift: boolean },
  ) => {
    const tokens = [
      ...shownFolders.map((folder) => ({ kind: 'folder' as const, id: folder.id })),
      ...files.map((file) => ({ kind: 'file' as const, id: file.id })),
    ];
    const next = applyTileSelection(
      { files: selectedFiles, folders: selectedFolders, anchor },
      tokens,
      kind,
      id,
      mods,
    );
    setSelectedFiles(next.files);
    setSelectedFolders(next.folders);
    setAnchor(next.anchor);
  };

  const removeSelectedFile = (id: string) =>
    setSelectedFiles((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  const removeSelectedFolder = (id: string) =>
    setSelectedFolders((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const actions = useFilesActions({
    folders,
    folderId,
    mutations,
    showToast,
    clearSelection,
    setSelectedFiles,
    setSelectedFolders,
    setFolderId,
    setLastFolderId,
    setModal,
  });
  const uploads = useFilesUploads({
    tab,
    folderId,
    searching,
    resolveLastFolder,
    stats,
    invalidate: mutations.invalidate,
    showToast,
  });
  const dnd = useFilesDnd({
    folders,
    files,
    tab,
    bodyTargetFolder,
    mutations,
    showToast,
    startUploads: uploads.startUploads,
    onRemoveSelectedFile: removeSelectedFile,
    onRemoveSelectedFolder: removeSelectedFolder,
  });
  const { dropTarget } = dnd;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (event.key !== 'Escape') return;
      const target = event.target as HTMLElement | null;
      if (target?.matches('[data-testid="search-input"]') && queryInput) {
        event.preventDefault();
        setQueryInput('');
        return;
      }
      if (selectedFiles.size > 0 || selectedFolders.size > 0) clearSelection();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [queryInput, selectedFiles.size, selectedFolders.size, clearSelection]);

  const { openFile, handleSelectionAction } = useFilesScreenHandlers({
    files,
    selectedFileList,
    selectedFolderList,
    tab,
    actions,
    showToast,
    navigateToFolder,
    clearSelection,
    setLightbox,
    setPreview,
    setModal,
  });

  const view = buildFilesView({ tab, folderId, query, folders, files, shownFolders, stats });
  const loadError =
    filesQuery.isError && !filesQuery.data
      ? mapFilesError(filesQuery.error, 'Проверьте соединение и попробуйте ещё раз.')
      : foldersQuery.isError && !foldersQuery.data
        ? mapFilesError(foldersQuery.error, 'Проверьте соединение и попробуйте ещё раз.')
        : null;
  const loading = !loadError && filesQuery.isLoading && !filesQuery.data;
  const isEmpty = !loading && !loadError && shownFolders.length === 0 && files.length === 0;

  const openNewFolder = () => {
    const parentId = tab === 'all' && !searching ? folderId : null;
    setModal({ type: 'new-folder', parentId });
  };

  const menuItems = (() => {
    if (!menu) return [];
    if (menu.kind === 'file') {
      return buildFileMenu(menu.file, {
        onOpen: () => openFile(menu.file),
        onDownload: () => void actions.downloadOne(menu.file),
        onRename: () => setModal({ type: 'rename-file', file: menu.file }),
        onMove: () => actions.openMoveModal([menu.file], []),
        onToggleFavorite: () => void actions.toggleFavorite([menu.file], []),
        onTrash: () =>
          setModal({ type: 'confirm', confirm: { kind: 'trash-file', file: menu.file } }),
        onRestore: () => void actions.restoreOne(menu.file),
        onPurge: () =>
          setModal({ type: 'confirm', confirm: { kind: 'purge-file', file: menu.file } }),
      });
    }
    if (menu.kind === 'folder') {
      return buildFolderMenu(menu.folder, {
        onOpen: () => navigateToFolder(menu.folder.id),
        onRename: () => setModal({ type: 'rename-folder', folder: menu.folder }),
        onMove: () => actions.openMoveModal([], [menu.folder]),
        onToggleFavorite: () => void actions.toggleFavorite([], [menu.folder]),
        onDelete: () =>
          setModal({ type: 'confirm', confirm: { kind: 'delete-folder', folder: menu.folder } }),
      });
    }
    const sortInput = {
      sort,
      direction,
      onSort: (next: FilesV2Sort) => setSort(next),
      onToggleDirection: () => setDirection((prev) => (prev === 'asc' ? 'desc' : 'asc')),
    };
    if (menu.kind === 'sort') return buildSortMenu(sortInput);
    return buildBackgroundMenu({
      ...sortInput,
      hasSelection,
      onPickFile: () => fileInputRef.current?.click(),
      onNewFolder: openNewFolder,
      onClearSelection: clearSelection,
    });
  })();

  const handleConfirm = (confirm: ConfirmState) => actions.runConfirm(confirm);

  return (
    <div className="vb files-v2" data-testid="files-v2">
      <FilesV2Header
        stats={stats}
        tabCounts={view.tabCounts}
        activeTab={tab}
        query={queryInput}
        onQueryChange={(value) => {
          setQueryInput(value);
          clearSelection();
        }}
        onQueryClear={() => {
          setQueryInput('');
          searchRef.current?.focus();
        }}
        searchInputRef={searchRef}
        onTabChange={switchTab}
        onNewFolder={openNewFolder}
        onUpload={() => fileInputRef.current?.click()}
      />
      <input
        ref={fileInputRef}
        type="file"
        id="fileInput"
        data-testid="file-input"
        className="fl-sr"
        multiple
        tabIndex={-1}
        aria-label="Выбрать файлы для загрузки"
        onChange={(event) => {
          const list = event.target.files ? Array.from(event.target.files) : [];
          event.target.value = '';
          if (list.length > 0) void uploads.startUploads(list);
        }}
      />
      <section className={`vb-main${hasSelection ? ' has-selection' : ''}`} aria-label="Файлы">
        <FilesV2Toolbar
          crumbs={view.crumbs}
          countLabel={view.countLabel}
          sort={sort}
          direction={direction}
          trash={tab === 'trash'}
          dropTarget={dropTarget}
          onCrumbClick={(id) => navigateToFolder(id)}
          onSortClick={({ x, y }) => setMenu({ kind: 'sort', x, y })}
          onDirectionToggle={() => setDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
          onEmptyTrash={() => setModal({ type: 'confirm', confirm: { kind: 'empty-trash' } })}
          onCrumbDragOver={dnd.onCrumbDragOver}
          onCrumbDrop={dnd.onCrumbDrop}
        />
        {searching ? (
          <div className="vb-searchinfo">
            <FilesLineIcon name="search" size={14} />
            <span>
              Поиск: «{query.trim()}» · найдено <b>{shownFolders.length + files.length}</b>
            </span>
            <button
              type="button"
              data-search-reset
              onClick={() => {
                setQueryInput('');
                clearSelection();
              }}
            >
              Сбросить
            </button>
          </div>
        ) : null}
        <FilesV2UploadList
          uploads={uploads.uploads}
          onRetry={uploads.retryUpload}
          onDismiss={uploads.dismissUpload}
        />
        <div
          className={`vb-body${dropTarget === 'body' ? ' is-drop-target' : ''}`}
          data-testid="files-body"
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (!target.closest('[data-tile], button, a, input') && hasSelection) clearSelection();
          }}
          onContextMenu={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest('[data-tile], button, a, input')) return;
            event.preventDefault();
            setMenu({ kind: 'background', x: event.clientX, y: event.clientY });
          }}
          onDragOver={dnd.onBodyDragOver}
          onDragLeave={dnd.onBodyDragLeave}
          onDrop={dnd.onBodyDrop}
        >
          {loading ? (
            <div className="vb-empty" data-testid="files-loading" data-empty-kind="loading">
              <span className="vb-empty-ico">
                <FilesLineIcon name="clock" size={26} />
              </span>
              <h3>Загрузка файлов…</h3>
            </div>
          ) : loadError ? (
            <FilesV2EmptyState
              kind="error"
              errorMessage={loadError}
              onRetry={() => {
                void filesQuery.refetch();
                void foldersQuery.refetch();
              }}
            />
          ) : isEmpty ? (
            <FilesV2EmptyState
              kind={view.emptyKind}
              query={query}
              sectionLabel={view.tabLabel}
              folderName={tab === 'all' ? view.currentFolderName : null}
              onResetSearch={() => {
                setQueryInput('');
                clearSelection();
              }}
              onShowAll={() => switchTab('all')}
              onUpload={() => fileInputRef.current?.click()}
              onRetry={() => void filesQuery.refetch()}
            />
          ) : (
            <FilesV2Grid
              folders={shownFolders}
              files={files}
              selectedFolderIds={selectedFolders.size > 0 ? selectedFolders : EMPTY_SET}
              selectedFileIds={selectedFiles.size > 0 ? selectedFiles : EMPTY_SET}
              dropTarget={dropTarget}
              previewUrl={(file) =>
                canPreviewImage(file) ? fileContentUrl(file.id, { inline: true }) : null
              }
              onFolderActivate={(folder, mods) => activateTile('folder', folder.id, mods)}
              onFileActivate={(file, mods) => activateTile('file', file.id, mods)}
              onFolderOpen={(folder) => navigateToFolder(folder.id)}
              onFileOpen={(file) => openFile(file)}
              onFolderContextMenu={(folder, { x, y }) => setMenu({ kind: 'folder', x, y, folder })}
              onFileContextMenu={(file, { x, y }) => setMenu({ kind: 'file', x, y, file })}
              onFolderDragStart={dnd.onFolderDragStart}
              onFileDragStart={dnd.onFileDragStart}
              onDragEnd={dnd.onDragEnd}
              onFolderDragOver={dnd.onFolderDragOver}
              onFolderDragLeave={dnd.onFolderDragLeave}
              onFolderDrop={dnd.onFolderDrop}
            />
          )}
        </div>
        <div className="vb-bulk-slot">
          {hasSelection ? (
            <FilesV2SelectionBar
              files={selectedFileList}
              folders={selectedFolderList}
              trashView={tab === 'trash'}
              onAction={handleSelectionAction}
            />
          ) : null}
        </div>
      </section>
      {menu ? (
        <FilesV2ContextMenu
          items={menuItems}
          x={menu.x}
          y={menu.y}
          kind={menu.kind}
          testId={menu.kind === 'sort' ? 'sort-menu' : 'context-menu'}
          width={menu.kind === 'sort' ? 236 : undefined}
          label={
            menu.kind === 'file'
              ? `Действия с файлом ${menu.file.name}`
              : menu.kind === 'folder'
                ? `Действия с папкой ${menu.folder.name}`
                : 'Действия с файлами'
          }
          onClose={() => setMenu(null)}
        />
      ) : null}
      {modal ? (
        <FilesModalsHost
          modal={modal}
          folders={folders}
          files={files}
          trashCount={stats?.trashCount ?? files.length}
          onClose={() => setModal(null)}
          onCreateFolder={async (parentId, name) => {
            const result = await actions.createFolder(parentId, name);
            if (result === null && (tab !== 'all' || searching)) {
              setTab('all');
              setQueryInput('');
              setFolderId(parentId);
              setLastFolderId(parentId);
            }
            return result;
          }}
          onRenameFolder={actions.renameFolder}
          onRenameFile={actions.renameFile}
          onMovePick={(move, target) => void actions.handleMovePick(move, target)}
          onConfirm={handleConfirm}
        />
      ) : null}
      {lightbox ? (
        <Lightbox
          images={lightbox.images}
          index={lightbox.index}
          imageUrl={(file) => fileContentUrl(file.id, { inline: true })}
          folderLabelOf={(file) => folderPathLabel(folders, file.folderId ?? null)}
          onIndexChange={(index) => setLightbox((prev) => (prev ? { ...prev, index } : prev))}
          onClose={() => setLightbox(null)}
        />
      ) : null}
      {preview ? (
        <QuickPreview
          file={preview}
          folderLabel={folderPathLabel(folders, preview.folderId ?? null)}
          inlineUrl={fileContentUrl(preview.id, { inline: true })}
          loadText={fetchFileInlineText}
          onDownload={(file) => void actions.downloadOne(file)}
          onClose={() => setPreview(null)}
        />
      ) : null}
      <FilesV2Toast toast={toast} />
      <div
        className={`fl-osdrop${uploads.osDragActive ? ' is-visible' : ''}`}
        aria-hidden={!uploads.osDragActive}
      >
        <div className="fl-osdrop-card">
          <span className="odico">
            <FilesLineIcon name="upload" size={26} />
          </span>
          <b>Отпустите файлы, чтобы загрузить</b>
          <span>Они попадут в текущую папку · до 10 МБ на файл</span>
        </div>
      </div>
    </div>
  );
}
