import type { DragEvent, MouseEvent } from 'react';
import type { FileFolder, FileItem, FileKind } from '@nexter/contracts';
import {
  FilesLineIcon,
  FlatFileIcon,
  GlassFolderIcon,
  type FilesLineIconName,
} from './files-icons';
export { FilesV2Header, FilesV2Toolbar } from './files-header';
export type { FilesV2HeaderProps, FilesV2ToolbarProps } from './files-header';
import { fileKind, formatStorageBytes, kindClass, kindLabel } from './files-model';

export interface TileMods {
  ctrl: boolean;
  shift: boolean;
}

export function modsFromEvent(
  event: MouseEvent | { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean },
): TileMods {
  return {
    ctrl: Boolean(event.ctrlKey || event.metaKey),
    shift: Boolean(event.shiftKey),
  };
}

export interface FilesV2GridProps {
  folders: readonly FileFolder[];
  files: readonly FileItem[];
  selectedFolderIds: ReadonlySet<string>;
  selectedFileIds: ReadonlySet<string>;
  dropTarget?: string | null;
  previewUrl: (file: FileItem) => string | null;
  onFolderActivate: (folder: FileFolder, mods: TileMods) => void;
  onFileActivate: (file: FileItem, mods: TileMods) => void;
  onFolderOpen: (folder: FileFolder) => void;
  onFileOpen: (file: FileItem) => void;
  onFolderContextMenu: (folder: FileFolder, position: { x: number; y: number }) => void;
  onFileContextMenu: (file: FileItem, position: { x: number; y: number }) => void;
  onFolderDragStart?: (folder: FileFolder, event: DragEvent<HTMLDivElement>) => void;
  onFileDragStart?: (file: FileItem, event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  onFolderDragOver?: (folder: FileFolder, event: DragEvent<HTMLDivElement>) => void;
  onFolderDragLeave?: (folder: FileFolder, event: DragEvent<HTMLDivElement>) => void;
  onFolderDrop?: (folder: FileFolder, event: DragEvent<HTMLDivElement>) => void;
}

function tileKeyDown(
  event: { key: string; preventDefault: () => void },
  onOpen: () => void,
  onSelect: () => void,
): void {
  if (event.key === 'Enter') {
    event.preventDefault();
    onOpen();
  } else if (event.key === ' ') {
    event.preventDefault();
    onSelect();
  }
}

export function FilesV2Grid({
  folders,
  files,
  selectedFolderIds,
  selectedFileIds,
  dropTarget,
  previewUrl,
  onFolderActivate,
  onFileActivate,
  onFolderOpen,
  onFileOpen,
  onFolderContextMenu,
  onFileContextMenu,
  onFolderDragStart,
  onFileDragStart,
  onDragEnd,
  onFolderDragOver,
  onFolderDragLeave,
  onFolderDrop,
}: FilesV2GridProps) {
  return (
    <div className="vb-grid" data-testid="file-grid" role="group" aria-label="Папки и файлы">
      {folders.map((folder) => {
        const selected = selectedFolderIds.has(folder.id);
        const dropActive = dropTarget === folder.id;
        return (
          <div
            key={folder.id}
            className={`vb-tile vb-tile-folder vb-tone-purple${selected ? ' is-selected' : ''}${
              dropActive ? ' is-drop-target' : ''
            }`}
            data-tile="folder"
            data-folder-id={folder.id}
            data-drop-folder={folder.id}
            data-drag-kind="folder"
            data-drag-id={folder.id}
            data-drag-name={folder.name}
            data-drag-icon="folder"
            role="button"
            tabIndex={0}
            aria-selected={selected}
            aria-label={`Папка ${folder.name}. Двойной клик — открыть`}
            title={folder.name}
            draggable
            onClick={(event) => {
              event.stopPropagation();
              onFolderActivate(folder, modsFromEvent(event));
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              onFolderOpen(folder);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onFolderContextMenu(folder, { x: event.clientX, y: event.clientY });
            }}
            onKeyDown={(event) =>
              tileKeyDown(
                event,
                () => onFolderOpen(folder),
                () => onFolderActivate(folder, { ctrl: false, shift: false }),
              )
            }
            onDragStart={(event) => onFolderDragStart?.(folder, event)}
            onDragEnd={() => onDragEnd?.()}
            onDragOver={(event) => onFolderDragOver?.(folder, event)}
            onDragLeave={(event) => onFolderDragLeave?.(folder, event)}
            onDrop={(event) => onFolderDrop?.(folder, event)}
          >
            <div className="vb-tile-preview">
              <span className="vb-tile-art vb-folder-art" aria-hidden="true">
                <span className="vb-art vb-art-closed">
                  <GlassFolderIcon size={92} />
                </span>
                <span className="vb-art vb-art-open">
                  <GlassFolderIcon open size={92} />
                </span>
              </span>
            </div>
            <div className="vb-tile-body">
              <b title={folder.name}>{folder.name}</b>
            </div>
          </div>
        );
      })}
      {files.map((file) => {
        const kind = fileKind(file);
        const selected = selectedFileIds.has(file.id);
        const preview = kind === 'image' ? previewUrl(file) : null;
        const trashed = Boolean(file.deletedAt);
        return (
          <div
            key={file.id}
            className={`vb-tile vb-tile-file ${kindClass(kind)}${selected ? ' is-selected' : ''}`}
            data-tile="file"
            data-file-id={file.id}
            data-file-kind={kind}
            data-drag-kind="file"
            data-drag-id={file.id}
            data-drag-name={file.name}
            data-drag-icon={kind}
            role="button"
            tabIndex={0}
            aria-selected={selected}
            aria-label={`${file.name}, ${kindLabel(kind)}, ${formatStorageBytes(file.sizeBytes)}`}
            title={file.name}
            draggable={!trashed}
            onClick={(event) => {
              event.stopPropagation();
              onFileActivate(file, modsFromEvent(event));
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              onFileOpen(file);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onFileContextMenu(file, { x: event.clientX, y: event.clientY });
            }}
            onKeyDown={(event) =>
              tileKeyDown(
                event,
                () => onFileOpen(file),
                () => onFileActivate(file, { ctrl: false, shift: false }),
              )
            }
            onDragStart={(event) => {
              if (!trashed) onFileDragStart?.(file, event);
            }}
            onDragEnd={() => onDragEnd?.()}
          >
            <div className={`vb-tile-preview${preview ? ' is-photo' : ''}`}>
              {preview ? (
                <span className="vb-photo-box">
                  <img className="vb-photo" src={preview} alt="" loading="lazy" draggable={false} />
                </span>
              ) : (
                <span className="vb-tile-art" aria-hidden="true">
                  <FlatFileIcon kind={kind} size={74} />
                </span>
              )}
            </div>
            <div className="vb-tile-body">
              <b title={file.name}>{file.name}</b>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export type SelectionAction =
  'open' | 'download' | 'rename' | 'move' | 'favorite' | 'delete' | 'clear' | 'restore' | 'purge';

export interface FilesV2SelectionBarProps {
  files: readonly FileItem[];
  folders: readonly FileFolder[];
  trashView: boolean;
  onAction: (action: SelectionAction) => void;
}

export function FilesV2SelectionBar({
  files,
  folders,
  trashView,
  onAction,
}: FilesV2SelectionBarProps) {
  const count = files.length + folders.length;
  if (count === 0) return null;
  const onlyFiles = folders.length === 0;
  const single = count === 1;
  const allFavorite =
    count > 0 && files.every((file) => file.favorite) && folders.every((folder) => folder.favorite);
  const favLabel = allFavorite ? 'Убрать из избранного' : 'В избранное';
  const bytes = files.reduce((sum, file) => sum + file.sizeBytes, 0);
  const openIcon: FilesLineIconName = folders.length
    ? 'folderOpen'
    : fileKind(files[0]!) === 'pdf'
      ? 'external'
      : 'folderOpen';

  const button = (action: SelectionAction, label: string, icon: FilesLineIconName, cls = '') => (
    <button
      type="button"
      className={`fl-btn sm${cls ? ` ${cls}` : ''}`}
      data-prime-act={action}
      onClick={() => onAction(action)}
    >
      <FilesLineIcon name={icon} size={14} /> {label}
    </button>
  );

  return (
    <div
      className="vb-bulk vb-selbottom"
      data-testid="selection-bar"
      data-unified-bar="true"
      data-sel-count={count}
      role="region"
      aria-label="Действия с выбранными объектами"
    >
      <span>
        Выбрано <b data-testid="bulk-count">{count}</b>
      </span>
      {files.length > 0 ? <span className="vb-bulk-size">{formatStorageBytes(bytes)}</span> : null}
      <span className="vb-bulk-sep" aria-hidden="true" />
      {trashView ? (
        <>
          {button('restore', 'Восстановить', 'restore', 'primary')}
          {button('purge', 'Удалить навсегда', 'trash', 'vb-danger')}
        </>
      ) : (
        <>
          {single ? button('open', 'Открыть', openIcon, 'primary') : null}
          {onlyFiles ? button('download', 'Скачать', 'download') : null}
          {single ? button('rename', 'Переименовать', 'pencil') : null}
          {button('move', 'Переместить в…', 'move')}
          {button('favorite', favLabel, 'star')}
          {button('delete', 'Удалить', 'trash', 'vb-danger')}
        </>
      )}
      <button
        type="button"
        className="fl-btn sm ghost"
        data-prime-act="clear"
        data-bulk-clear
        onClick={() => onAction('clear')}
      >
        <FilesLineIcon name="x" size={14} /> Снять выделение
      </button>
    </div>
  );
}

export type FilesV2EmptyKind = 'search' | 'trash' | 'favorites' | 'section' | 'folder' | 'error';

export interface FilesV2EmptyStateProps {
  kind: FilesV2EmptyKind;
  query?: string;
  sectionLabel?: string;
  folderName?: string | null;
  errorMessage?: string;
  onResetSearch?: () => void;
  onShowAll?: () => void;
  onUpload?: () => void;
  onRetry?: () => void;
}

export function FilesV2EmptyState({
  kind,
  query,
  sectionLabel,
  folderName,
  errorMessage,
  onResetSearch,
  onShowAll,
  onUpload,
  onRetry,
}: FilesV2EmptyStateProps) {
  if (kind === 'search') {
    return (
      <div className="vb-empty" data-testid="empty-state" data-empty-kind="search">
        <span className="vb-empty-ico">
          <FilesLineIcon name="search" size={26} />
        </span>
        <h3>Ничего не найдено</h3>
        <p>
          По запросу «{(query ?? '').trim()}» ничего нет. Проверьте имя файла или папки либо
          сбросьте поиск.
        </p>
        <button type="button" className="fl-btn primary" data-empty-reset onClick={onResetSearch}>
          Сбросить поиск
        </button>
      </div>
    );
  }
  if (kind === 'trash') {
    return (
      <div className="vb-empty" data-testid="empty-state" data-empty-kind="trash">
        <span className="vb-empty-ico">
          <FilesLineIcon name="trash" size={26} />
        </span>
        <h3>Корзина пуста</h3>
        <p>Удалённые файлы появятся здесь и будут доступны для восстановления.</p>
      </div>
    );
  }
  if (kind === 'favorites') {
    return (
      <div className="vb-empty" data-testid="empty-state" data-empty-kind="favorites">
        <span className="vb-empty-ico">
          <FilesLineIcon name="star" size={26} />
        </span>
        <h3>В избранном пока пусто</h3>
        <p>
          Добавляйте важные файлы и папки в избранное через контекстное меню или нижнюю панель
          действий — они всегда будут под рукой.
        </p>
      </div>
    );
  }
  if (kind === 'section') {
    return (
      <div className="vb-empty" data-testid="empty-state" data-empty-kind="section">
        <span className="vb-empty-ico">
          <FilesLineIcon name="fileText" size={26} />
        </span>
        <h3>В разделе «{sectionLabel ?? 'Файлы'}» пока пусто</h3>
        <p>
          Файлы этого типа появятся здесь, как только вы их загрузите или перенесёте из корзины.
        </p>
        <button type="button" className="fl-btn primary" data-empty-all onClick={onShowAll}>
          Показать все файлы
        </button>
      </div>
    );
  }
  if (kind === 'error') {
    return (
      <div className="vb-empty" data-testid="empty-state" data-empty-kind="error">
        <span className="vb-empty-ico">
          <FilesLineIcon name="alert" size={26} />
        </span>
        <h3>Не удалось загрузить файлы</h3>
        <p>{errorMessage || 'Проверьте соединение и попробуйте ещё раз.'}</p>
        <button type="button" className="fl-btn primary" data-empty-retry onClick={onRetry}>
          Повторить
        </button>
      </div>
    );
  }
  return (
    <div className="vb-empty" data-testid="empty-state" data-empty-kind="folder">
      <span className="vb-empty-ico vb-folder-empty">
        <GlassFolderIcon open size={54} />
      </span>
      <h3>{folderName ? `В папке «${folderName}» пока пусто` : 'В хранилище пока пусто'}</h3>
      <p>
        Загрузите файл кнопкой «Загрузить» в шапке или перетащите его сюда. Новую папку можно
        создать там же — кнопкой «Новая папка».
      </p>
      <button type="button" className="fl-btn primary" data-empty-upload onClick={onUpload}>
        <FilesLineIcon name="upload" size={14} /> Загрузить файл
      </button>
    </div>
  );
}

export interface FilesV2UploadRow {
  id: string;
  name: string;
  kind: FileKind;
  loaded: number;
  total: number;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'error';
  error?: string;
}

const KIND_LINE_ICON: Record<FileKind, FilesLineIconName> = {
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

export interface FilesV2UploadListProps {
  uploads: readonly FilesV2UploadRow[];
  onRetry?: (id: string) => void;
  onDismiss?: (id: string) => void;
}

export function FilesV2UploadList({ uploads, onRetry, onDismiss }: FilesV2UploadListProps) {
  if (uploads.length === 0) return null;
  return (
    <div className="fl-uploads" role="status" aria-live="polite" data-testid="upload-list">
      {uploads.map((upload) => {
        const icon = KIND_LINE_ICON[upload.kind] ?? 'file';
        const percent = Math.max(0, Math.min(100, Math.round(upload.progress)));
        return (
          <div
            key={upload.id}
            className="fl-upload-row"
            data-upload-id={upload.id}
            data-upload-status={upload.status}
          >
            <span className={`uico ${kindClass(upload.kind)}`}>
              <FilesLineIcon name={icon} size={15} />
            </span>
            <div className="umain">
              <div className="utop">
                <b title={upload.name}>{upload.name}</b>
                <span>
                  {upload.status === 'done'
                    ? 'Готово'
                    : upload.status === 'error'
                      ? 'Ошибка'
                      : upload.status === 'queued'
                        ? 'В очереди'
                        : `${percent}%`}
                </span>
              </div>
              <div className="ubar">
                <i style={{ width: `${upload.status === 'error' ? 100 : percent}%` }} />
              </div>
              {upload.status === 'error' && upload.error ? (
                <div className="uerr" role="alert" data-testid="upload-error">
                  <span>{upload.error}</span>
                  {onRetry ? (
                    <button type="button" onClick={() => onRetry(upload.id)}>
                      Повторить
                    </button>
                  ) : null}
                  {onDismiss ? (
                    <button
                      type="button"
                      aria-label="Скрыть ошибку"
                      onClick={() => onDismiss(upload.id)}
                    >
                      Скрыть
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface FilesV2ToastData {
  id: number;
  message: string;
  icon?: FilesLineIconName;
}

export function FilesV2Toast({ toast }: { toast: FilesV2ToastData | null }) {
  if (!toast) return null;
  return (
    <div className="fl-toast is-visible" role="status" data-testid="toast">
      <span className="tico">
        <FilesLineIcon name={toast.icon ?? 'check'} size={14} />
      </span>
      <span>{toast.message}</span>
    </div>
  );
}
