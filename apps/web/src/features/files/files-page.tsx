import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  ArchiveIcon,
  AudioIcon,
  DataIcon,
  DocumentIcon,
  DownloadIcon,
  FileIcon,
  FolderDownIcon,
  FolderIcon,
  ImageIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { deleteFile, downloadFile, fetchFiles, saveBlobToFiles } from '@/lib/api';
import { formatBytes } from '@/lib/attachments';
import { useConfirm } from '@/lib/confirm';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import { formatDate } from '@/lib/format';
import { FILE_MAX_BYTES, type FileItem } from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { WorkspaceToolbar, type WorkspaceView } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
import { cn } from '@/lib/utils';
import {
  fileGroup,
  fileGroupCounts,
  fileGroups,
  truncateFileName,
  type FileGroup,
} from './file-groups';

type FileSort = 'updated' | 'created';

const sourceLabels: Record<FileItem['sourceKind'], string> = {
  upload: 'Загружен',
  note: 'Из заметки',
  task: 'Из задачи',
  sandbox_report: 'Отчёт прогона',
  export: 'Экспорт',
};

function fileIcon(file: FileItem, className = '') {
  switch (fileGroup(file)) {
    case 'documents':
      return <DocumentIcon className={className} />;
    case 'images':
      return <ImageIcon className={className} />;
    case 'audio':
      return <AudioIcon className={className} />;
    case 'data':
      return <DataIcon className={className} />;
    case 'archives':
      return <ArchiveIcon className={className} />;
    default:
      return <FileIcon className={className} />;
  }
}

function fileToUpload(file: File): Promise<FileItem> {
  return saveBlobToFiles({
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    blob: file,
    sourceKind: 'upload',
  });
}

export function FilesPage({
  search,
  onSearch,
  sectionTabs,
}: {
  search: string;
  onSearch: (value: string) => void;
  sectionTabs: ReactNode;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const [dragActive, setDragActive] = useState(false);
  const [sort, setSort] = useState<FileSort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [view, setView] = useState<WorkspaceView>('grid');
  const [group, setGroup] = useState<FileGroup>('all');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const files = useQuery({
    queryKey: ['files', search, sort, direction],
    queryFn: () =>
      fetchFiles({
        search: search || undefined,
        sort,
        direction,
      }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['files'] });
    void queryClient.invalidateQueries({ queryKey: ['ws-counts'] });
  };

  const uploadMutation = useMutation({
    mutationFn: fileToUpload,
    onSuccess: () => {
      setUploadError(null);
      invalidate();
    },
    onError: (error) => setUploadError(toRussianError(error, 'Не удалось сохранить файл')),
  });

  const deleteMutation = useMutation({
    mutationFn: (file: FileItem) => deleteFile(file.id),
    onSuccess: () => {
      setPageError(null);
      invalidate();
    },
    onError: (error) => setPageError(toRussianError(error, 'Не удалось удалить файл')),
  });

  function changeSort(next: FileSort): void {
    if (next === sort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(next);
    setDirection('asc');
  }

  function pickFile(file: File | null): void {
    if (!file) return;
    if (file.size > FILE_MAX_BYTES) {
      setUploadError(`Файл больше ${FILE_MAX_BYTES / (1024 * 1024)} МБ`);
      return;
    }
    setUploadError(null);
    uploadMutation.mutate(file);
  }

  async function handleDownload(file: FileItem): Promise<void> {
    setDownloadingId(file.id);
    setPageError(null);
    try {
      await downloadFile(file);
    } catch (error) {
      setPageError(toRussianError(error, 'Не удалось скачать файл'));
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(file: FileItem): Promise<void> {
    const confirmed = await confirm({
      title: 'Удалить файл?',
      description: `«${file.name}» будет удалён без возможности восстановления.`,
      confirmLabel: 'Удалить',
      cancelLabel: 'Отмена',
      variant: 'danger',
    });
    if (confirmed) deleteMutation.mutate(file);
  }

  const rows = files.data?.data ?? [];
  const groupCounts = fileGroupCounts(rows);
  const visibleRows = group === 'all' ? rows : rows.filter((file) => fileGroup(file) === group);
  const actions = (file: FileItem, compact = false) => (
    <div className="flex items-center gap-0.5">
      <Button
        variant="ghost"
        className={cn('p-0', compact ? 'h-7 w-7' : 'h-8 w-8')}
        aria-label={`Скачать ${file.name}`}
        title="Скачать"
        disabled={downloadingId === file.id}
        onClick={() => void handleDownload(file)}
      >
        <DownloadIcon />
      </Button>
      <Button
        variant="ghost"
        className={cn('text-zinc-500 hover:text-red-700', compact ? 'h-7 w-7 p-0' : 'h-8 w-8 p-0')}
        aria-label={`Удалить ${file.name}`}
        title="Удалить"
        disabled={deleteMutation.isPending}
        onClick={() => void handleDelete(file)}
      >
        <TrashIcon />
      </Button>
    </div>
  );

  return (
    <div className={signal ? 'ws-section' : 'space-y-4'}>
      <WorkspaceHeader
        search={search}
        onSearch={onSearch}
        sorts={[
          { value: 'updated', label: 'По изменению' },
          { value: 'created', label: 'По созданию' },
        ]}
        sort={sort}
        onSort={changeSort}
        view={view}
        onView={setView}
      />
      <WorkspaceToolbar
        sectionTabs={sectionTabs}
        view={view}
        onView={setView}
        action={
          <Button onClick={() => inputRef.current?.click()} disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? 'Загружаю…' : 'Новый файл'}
          </Button>
        }
      />

      <div className={signal ? 'files-groups ws-file-groups' : 'files-groups flex flex-wrap gap-2'}>
        {fileGroups.map((item) => {
          const active = item.value === group;
          return (
            <button
              key={item.value}
              type="button"
              data-file-group={item.value}
              aria-pressed={active}
              onClick={() => setGroup(item.value)}
              className={cn(
                signal
                  ? 'ws-group-pill'
                  : 'ui-filter-tab inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
                !signal &&
                  (active
                    ? studio
                      ? 'border-[#ddd3ff] bg-[#f1edff] font-medium text-[#5b21b6]'
                      : 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'),
                signal && active && 'active',
              )}
            >
              <FolderIcon className="h-4 w-4" />
              {item.label}
              <span
                className={
                  signal
                    ? undefined
                    : cn(
                        'ui-filter-count rounded-full px-1.5 text-[10px] tabular-nums',
                        active
                          ? studio
                            ? 'bg-white/80 text-[#5b21b6]'
                            : 'bg-white text-emerald-800'
                          : 'bg-zinc-100 text-zinc-500',
                      )
                }
              >
                {groupCounts[item.value]}
              </span>
            </button>
          );
        })}
      </div>

      {pageError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {pageError}
        </div>
      ) : null}

      {files.isPending ? <LoadingRows rows={6} /> : null}
      {files.isError ? (
        <ErrorState
          message={toRussianError(files.error, 'Не удалось загрузить файлы')}
          onRetry={() => void files.refetch()}
        />
      ) : null}

      {!files.isPending && !files.isError && signal ? (
        <div
          className={`ws-files-drop ${dragActive ? 'drag-over' : ''}`}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragActive(false);
            const dropped = event.dataTransfer.files?.[0] ?? null;
            if (dropped) pickFile(dropped);
          }}
        >
          {visibleRows.length === 0 ? (
            <div className="ws-empty">
              <FolderDownIcon className="h-6 w-6" />
              <b>{rows.length === 0 ? 'Файлов нет' : 'Файлов не найдено'}</b>
              <span>
                {rows.length === 0
                  ? 'Загрузите первый файл кнопкой «Новый файл» или перетащите его сюда.'
                  : 'Измените группу или поисковый запрос.'}
              </span>
            </div>
          ) : view === 'grid' ? (
            <div className="files-collection ws-files-grid">
              {visibleRows.map((file) => (
                <article
                  key={file.id}
                  data-file-card
                  data-file-kind={fileGroup(file)}
                  className={`ws-file-tile tone-${fileGroup(file)}`}
                >
                  <div className="ws-file-tile-top">
                    <span className="ws-file-tile-ic">{fileIcon(file, 'h-5 w-5')}</span>
                    <div className="ws-file-tile-actions">
                      <button
                        type="button"
                        className="ws-icon-btn"
                        aria-label={`Скачать ${file.name}`}
                        title="Скачать"
                        disabled={downloadingId === file.id}
                        onClick={() => void handleDownload(file)}
                      >
                        <DownloadIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="ws-icon-btn danger"
                        aria-label={`Удалить ${file.name}`}
                        title="Удалить"
                        disabled={deleteMutation.isPending}
                        onClick={() => void handleDelete(file)}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="ws-file-tile-main">
                    <span className="ws-file-tile-name" title={file.name}>
                      {truncateFileName(file.name, 22)}
                    </span>
                    <span className="ws-file-tile-meta">
                      {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                    </span>
                    <span className={`ws-source-badge source-${file.sourceKind}`}>
                      {sourceLabels[file.sourceKind]}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="files-collection ws-files-list">
              {visibleRows.map((file) => (
                <article
                  key={file.id}
                  data-file-card
                  data-file-kind={fileGroup(file)}
                  className="ws-file-row"
                >
                  <span className={`ws-file-row-ic tone-${fileGroup(file)}`}>
                    {fileIcon(file, 'h-4 w-4')}
                  </span>
                  <div className="ws-file-row-main">
                    <div className="ws-file-row-line">
                      <span className="ws-file-row-name" title={file.name}>
                        {file.name}
                      </span>
                      <span className={`ws-source-badge source-${file.sourceKind}`}>
                        {sourceLabels[file.sourceKind]}
                      </span>
                    </div>
                    <span className="ws-file-row-meta">
                      {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                    </span>
                  </div>
                  <div className="ws-row-actions">
                    <button
                      type="button"
                      className="ws-icon-btn"
                      aria-label={`Скачать ${file.name}`}
                      title="Скачать"
                      disabled={downloadingId === file.id}
                      onClick={() => void handleDownload(file)}
                    >
                      <DownloadIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="ws-icon-btn danger"
                      aria-label={`Удалить ${file.name}`}
                      title="Удалить"
                      disabled={deleteMutation.isPending}
                      onClick={() => void handleDelete(file)}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <div className="ws-files-drop-hint">
            <FolderDownIcon className="h-3.5 w-3.5" />
            Перетащите файлы сюда, чтобы загрузить · до {FILE_MAX_BYTES / (1024 * 1024)} МБ
          </div>
        </div>
      ) : null}

      {!files.isPending && !files.isError && !signal ? (
        <div
          className={
            view === 'grid'
              ? 'files-collection grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2.5'
              : 'files-collection space-y-2'
          }
        >
          {visibleRows.map((file) =>
            view === 'grid' ? (
              <div
                key={file.id}
                data-file-card
                data-file-kind={fileGroup(file)}
                className={cn(
                  'group flex h-[156px] min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white p-3 shadow-sm transition',
                  studio ? 'hover:border-[#d8d2ff]' : 'hover:border-zinc-300',
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <span
                    className={cn(
                      'ui2-file-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                      studio ? 'bg-[#f1edff] text-[#6c4cf1]' : 'bg-sky-50 text-sky-700',
                    )}
                  >
                    {fileIcon(file, 'h-5 w-5')}
                  </span>
                  {actions(file, true)}
                </div>
                <div className="mt-auto min-w-0 pt-2">
                  <div
                    className="truncate text-[13px] font-semibold leading-5 text-zinc-900"
                    title={file.name}
                  >
                    {truncateFileName(file.name, 20)}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                    {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                  </div>
                  <Badge
                    tone="neutral"
                    className="mt-2 max-w-full truncate border-zinc-200 bg-zinc-50 px-2 py-0 text-[10px] text-zinc-500"
                  >
                    {sourceLabels[file.sourceKind]}
                  </Badge>
                </div>
              </div>
            ) : (
              <Card
                key={file.id}
                className="ui2-file-row flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`ui2-file-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      studio ? 'bg-[#f1edff] text-[#6d4aff]' : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {fileIcon(file, 'h-4 w-4')}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-zinc-900">
                        {file.name}
                      </span>
                      <Badge tone="info">{sourceLabels[file.sourceKind]}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                    </div>
                  </div>
                </div>
                {actions(file)}
              </Card>
            ),
          )}
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        aria-label="Выбрать файл"
        onChange={(event) => {
          pickFile(event.target.files?.[0] ?? null);
          event.target.value = '';
        }}
      />

      {uploadMutation.isPending ? (
        signal ? (
          <div className="ws-upload-strip">
            <div className="ws-upload-head">
              <span className="ws-spinner" />
              <b>Загрузка файла…</b>
            </div>
            <div role="progressbar" aria-label="Загрузка файла" className="ws-upload-bar">
              <i />
            </div>
          </div>
        ) : (
          <div
            role="progressbar"
            aria-label="Загрузка файла"
            className="h-2 overflow-hidden rounded-full bg-zinc-200"
          >
            <div className="upload-progress h-full w-2/3 rounded-full bg-[#6d4aff]" />
          </div>
        )
      ) : null}

      {uploadError ? (
        <p className={signal ? 'ws-inline-error' : 'text-sm text-red-700'}>{uploadError}</p>
      ) : null}
    </div>
  );
}
