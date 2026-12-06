import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { DownloadIcon, FileIcon, ImageIcon, TrashIcon } from '@/components/ui/icons';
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
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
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
      setUploadOpen(false);
      setSelectedFile(null);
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
      setSelectedFile(null);
      setUploadError(`Файл больше ${FILE_MAX_BYTES / (1024 * 1024)} МБ`);
      return;
    }
    setSelectedFile(file);
    setUploadError(null);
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
        action={<Button onClick={() => setUploadOpen(true)}>Новый файл</Button>}
      />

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
        rows.length === 0 ? (
          <Card>
            <CardTitle>{search ? 'Ничего не найдено' : 'Файлов нет'}</CardTitle>
            <CardDescription>
              {search
                ? `По запросу «${search}» файлов нет.`
                : 'Загрузите первый файл или сохраните вложение из заметки, задачи или отчёта.'}
            </CardDescription>
            {search ? null : (
              <Button className="mt-4" onClick={() => setUploadOpen(true)}>
                Новый файл
              </Button>
            )}
          </Card>
        ) : (
          <div
            className={
              view === 'grid'
                ? 'files-collection grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
                : 'files-collection space-y-2'
            }
          >
            {rows.map((file) =>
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
                    <div className="truncate text-base font-semibold text-zinc-900">
                      {file.name}
                    </div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                    </div>
                    <Badge className="mt-2" tone="info">
                      {sourceLabels[file.sourceKind]}
                    </Badge>
                  </div>
                </Card>
              ) : (
                <Card
                  key={file.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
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
        )
      ) : null}

      <Drawer
        open={uploadOpen}
        onClose={() => {
          if (uploadMutation.isPending) return;
          setUploadOpen(false);
          setSelectedFile(null);
          setUploadError(null);
        }}
        title="Новый файл"
        description={`До ${FILE_MAX_BYTES / (1024 * 1024)} МБ. Файл появится в разделе «Файлы».`}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setUploadOpen(false);
                setSelectedFile(null);
                setUploadError(null);
              }}
              disabled={uploadMutation.isPending}
            >
              Отмена
            </Button>
            <Button
              onClick={() => {
                if (selectedFile) uploadMutation.mutate(selectedFile);
              }}
              disabled={!selectedFile || uploadMutation.isPending}
            >
              {uploadMutation.isPending ? 'Загружаю…' : 'Загрузить'}
            </Button>
          </>
        }
      >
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
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          className="cursor-pointer rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center transition hover:border-zinc-400 hover:bg-zinc-50"
        >
          <FileIcon className="mx-auto h-8 w-8 text-zinc-400" />
          {selectedFile ? (
            <>
              <p className="mt-3 truncate text-sm font-medium text-zinc-800">{selectedFile.name}</p>
              <p className="mt-1 text-xs text-zinc-500">{formatBytes(selectedFile.size)}</p>
              <p className="mt-2 text-xs text-emerald-700">Нажмите, чтобы выбрать другой файл</p>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm font-medium text-zinc-800">Выберите файл</p>
              <p className="mt-1 text-xs text-zinc-500">Нажмите, чтобы открыть проводник</p>
            </>
          )}
        </div>
        {uploadError ? <p className="mt-3 text-sm text-red-700">{uploadError}</p> : null}
      </Drawer>
    </div>
  );
}
