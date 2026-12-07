import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DownloadIcon, FileIcon, FolderIcon, ImageIcon, TrashIcon } from '@/components/ui/icons';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { deleteFile, downloadFile, fetchFiles, saveBlobToFiles } from '@/lib/api';
import { formatBytes } from '@/lib/attachments';
import { useConfirm } from '@/lib/confirm';
import { useStudioDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import { formatDate } from '@/lib/format';
import { FILE_MAX_BYTES, type FileItem } from '@nexter/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { WorkspaceToolbar, type WorkspaceView } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
import { cn } from '@/lib/utils';
import { fileGroup, fileGroupCounts, fileGroups, type FileGroup } from './file-groups';

type FileSort = 'updated' | 'created';

const sourceLabels: Record<FileItem['sourceKind'], string> = {
  upload: 'Загружен',
  note: 'Из заметки',
  task: 'Из задачи',
  sandbox_report: 'Отчёт прогона',
  export: 'Экспорт',
};

function fileIcon(file: FileItem) {
  return file.mimeType.startsWith('image/') ? <ImageIcon /> : <FileIcon />;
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
  const [sort, setSort] = useState<FileSort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [view, setView] = useState<WorkspaceView>('list');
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
  const actions = (file: FileItem) => (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        className="h-8 w-8 p-0"
        aria-label={`Скачать ${file.name}`}
        title="Скачать"
        disabled={downloadingId === file.id}
        onClick={() => void handleDownload(file)}
      >
        <DownloadIcon />
      </Button>
      <Button
        variant="ghost"
        className="h-8 w-8 p-0 text-zinc-500 hover:text-red-700"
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
    <div className="space-y-4">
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
        sorts={
          studio
            ? undefined
            : [
                { value: 'updated', label: 'По изменению' },
                { value: 'created', label: 'По созданию' },
              ]
        }
        sort={sort}
        onSort={changeSort}
        view={view}
        onView={setView}
        action={
          <Button onClick={() => inputRef.current?.click()} disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? 'Загружаю…' : 'Новый файл'}
          </Button>
        }
      />

      <div className="files-groups flex flex-wrap gap-2">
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
                'inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
                active
                  ? studio
                    ? 'border-[#ddd3ff] bg-[#f1edff] font-medium text-[#5b21b6]'
                    : 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
              )}
            >
              <FolderIcon className="h-4 w-4" />
              {item.label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-[10px] tabular-nums',
                  active
                    ? studio
                      ? 'bg-white/80 text-[#5b21b6]'
                      : 'bg-white text-emerald-800'
                    : 'bg-zinc-100 text-zinc-500',
                )}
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

      {!files.isPending && !files.isError ? (
        <div
          className={
            view === 'grid'
              ? 'files-collection grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
              : 'files-collection space-y-2'
          }
        >
          {visibleRows.map((file) =>
            view === 'grid' ? (
              <Card key={file.id} className="flex h-full flex-col gap-4 p-4">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      studio ? 'bg-[#f1edff] text-[#6d4aff]' : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {fileIcon(file)}
                  </span>
                  {actions(file)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-base font-semibold text-zinc-900">{file.name}</div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                  </div>
                  <Badge className="mt-2" tone="info">
                    {sourceLabels[file.sourceKind]}
                  </Badge>
                </div>
              </Card>
            ) : (
              <Card key={file.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      studio ? 'bg-[#f1edff] text-[#6d4aff]' : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {fileIcon(file)}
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
        <div
          role="progressbar"
          aria-label="Загрузка файла"
          className="h-2 overflow-hidden rounded-full bg-zinc-200"
        >
          <div className="upload-progress h-full w-2/3 rounded-full bg-[#6d4aff]" />
        </div>
      ) : null}

      {uploadError ? <p className="text-sm text-red-700">{uploadError}</p> : null}
    </div>
  );
}
