import { Fragment } from 'react';
import type { DragEvent, RefObject } from 'react';
import type { FileStats } from '@nexter/contracts';
import { FilesLineIcon, type FilesLineIconName } from './files-icons';
import {
  FILES_V2_SORT_LABELS,
  FILES_V2_TABS,
  formatStorageBytes,
  pluralFiles,
  pluralFolders,
  tabCountLabel,
  type FilesV2Sort,
  type FilesV2TabId,
  type FolderCrumb,
} from './files-model';

export interface FilesV2HeaderProps {
  stats: Pick<FileStats, 'filesCount' | 'foldersCount' | 'totalBytes' | 'quotaBytes'> | null;
  tabCounts: Record<FilesV2TabId, number>;
  activeTab: FilesV2TabId;
  query: string;
  onQueryChange: (value: string) => void;
  onQueryClear: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onTabChange: (tab: FilesV2TabId) => void;
  onNewFolder: () => void;
  onUpload: () => void;
}

export function FilesV2Header({
  stats,
  tabCounts,
  activeTab,
  query,
  onQueryChange,
  onQueryClear,
  searchInputRef,
  onTabChange,
  onNewFolder,
  onUpload,
}: FilesV2HeaderProps) {
  const statsLine = stats
    ? `${pluralFiles(stats.filesCount)} · ${pluralFolders(stats.foldersCount)} · ${formatStorageBytes(
        stats.totalBytes,
      )} из ${formatStorageBytes(stats.quotaBytes)}`
    : 'Загрузка…';

  return (
    <header className="vb-cmd">
      <div className="vb-cmd-top">
        <div className="vb-cmd-title">
          <h1>Файлы</h1>
          <span className="vb-cmd-dot" aria-hidden="true" />
          <p data-testid="header-stats" title="Краткая статистика хранилища">
            {statsLine}
          </p>
        </div>
        <div className="vb-search" role="search">
          <FilesLineIcon name="search" size={16} />
          <input
            ref={searchInputRef}
            type="text"
            data-testid="search-input"
            aria-label="Поиск по файлам"
            placeholder="Поиск по файлам"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              data-search-clear
              aria-label="Очистить поиск"
              onClick={onQueryClear}
            >
              <FilesLineIcon name="x" size={14} />
            </button>
          ) : (
            <kbd>Ctrl K</kbd>
          )}
        </div>
        <div className="vb-cmd-actions">
          <button
            type="button"
            className="vb-cmd-btn"
            data-testid="new-folder-btn"
            onClick={onNewFolder}
          >
            <FilesLineIcon name="folderPlus" size={15} /> Новая папка
          </button>
          <button
            type="button"
            className="vb-cmd-btn primary"
            data-testid="upload-btn"
            onClick={onUpload}
          >
            <FilesLineIcon name="upload" size={15} /> Загрузить
          </button>
        </div>
      </div>
      <div className="vb-tabs" role="tablist" aria-label="Типы файлов и разделы">
        {FILES_V2_TABS.map((tab) => {
          const active = activeTab === tab.id;
          const count = tabCounts[tab.id] ?? 0;
          const small = tabCountLabel(tab.id, count);
          return (
            <button
              key={tab.id}
              type="button"
              className={`vb-tab${active ? ' is-active' : ''}${tab.smart ? ' is-smart' : ''}`}
              role="tab"
              aria-selected={active}
              data-vb-tab={tab.id}
              data-count={count}
              data-smart-tab={tab.smart ? tab.id : undefined}
              data-type-filter={!tab.smart ? tab.id : undefined}
              title={`${tab.label} — ${small}`}
              onClick={() => onTabChange(tab.id)}
            >
              <span
                className={`vb-tab-ic${
                  tab.id === 'favorites' ? ' is-fav' : tab.id === 'trash' ? ' is-trash' : ''
                }`}
              >
                <FilesLineIcon name={tab.icon} size={16} />
              </span>
              <span className="vb-tab-copy">
                <b>{tab.label}</b>
                <small>{small}</small>
              </span>
            </button>
          );
        })}
      </div>
    </header>
  );
}

export interface FilesV2ToolbarProps {
  crumbs: readonly FolderCrumb[];
  countLabel: string;
  sort: FilesV2Sort;
  direction: 'asc' | 'desc';
  trash: boolean;
  dropTarget?: string | null;
  onCrumbClick: (id: string | null) => void;
  onSortClick: (position: { x: number; y: number }) => void;
  onDirectionToggle: () => void;
  onEmptyTrash: () => void;
  onCrumbDragOver?: (targetId: string | null, event: DragEvent<HTMLButtonElement>) => void;
  onCrumbDrop?: (targetId: string | null, event: DragEvent<HTMLButtonElement>) => void;
}

export function FilesV2Toolbar({
  crumbs,
  countLabel,
  sort,
  direction,
  trash,
  dropTarget,
  onCrumbClick,
  onSortClick,
  onDirectionToggle,
  onEmptyTrash,
  onCrumbDragOver,
  onCrumbDrop,
}: FilesV2ToolbarProps) {
  const sortIcon: FilesLineIconName =
    sort === 'name' ? 'fileText' : sort === 'size' ? 'hardDrive' : 'arrowsUpDown';

  return (
    <div className="vb-mainbar">
      <nav className="vb-crumbs" data-testid="breadcrumb" aria-label="Путь к папке">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          if (last) {
            return (
              <span
                key={`${crumb.id ?? 'root'}-${index}`}
                className="vb-crumb is-current"
                aria-current="page"
              >
                {crumb.name}
              </span>
            );
          }
          const key = crumb.id ?? 'root';
          const activeDrop = dropTarget === key;
          return (
            <Fragment key={`${key}-${index}`}>
              <button
                type="button"
                className={`vb-crumb${activeDrop ? ' is-drop-target' : ''}`}
                data-crumb={key}
                data-drop-folder={key}
                onClick={() => onCrumbClick(crumb.id)}
                onDragOver={(event) => onCrumbDragOver?.(crumb.id, event)}
                onDrop={(event) => onCrumbDrop?.(crumb.id, event)}
              >
                {crumb.name}
              </button>
              <FilesLineIcon name="chevronRight" size={13} />
            </Fragment>
          );
        })}
      </nav>
      <div className="vb-main-tools">
        <span className="vb-count" data-testid="view-count">
          {countLabel}
        </span>
        {trash ? (
          <button
            type="button"
            className="fl-btn sm vb-trashbtn"
            data-testid="empty-trash-btn"
            onClick={onEmptyTrash}
          >
            <FilesLineIcon name="trash" size={13} /> Очистить
          </button>
        ) : null}
        <button
          type="button"
          className="vb-sortbtn"
          data-testid="sort-btn"
          aria-haspopup="menu"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            onSortClick({ x: rect.left, y: rect.bottom + 6 });
          }}
        >
          <FilesLineIcon name={sortIcon} size={15} />
          <span>{FILES_V2_SORT_LABELS[sort]}</span>
          <FilesLineIcon name="chevronDown" size={13} />
        </button>
        <button
          type="button"
          className={`vb-dirbtn${direction === 'asc' ? ' is-asc' : ''}`}
          data-testid="sort-dir"
          aria-label={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
          title={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
          onClick={onDirectionToggle}
        >
          <FilesLineIcon name="arrowUp" size={15} />
        </button>
      </div>
    </div>
  );
}
