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
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { WorkspaceToolbar, type WorkspaceView } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { WorkspaceViewToggle } from '../workspace/workspace-toolbar';
import { SignalIcon, type SignalIconName } from '../workspace/signal-icons';
import { SignalConfirm, useSignalKeyHandler } from '../workspace/signal-overlays';
import {
  extOf,
  fmtBytes,
  holdMs,
  stampLabel,
  truncateFileName as signalTruncateFileName,
} from '../workspace/signal-utils';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { cn } from '@/lib/utils';
import {
  fileGroup,
  fileGroupCounts,
  fileGroups,
  truncateFileName,
  type FileGroup,
} from './file-groups';

type FileSort = 'updated' | 'created';
type SignalPreviewKind = 'image' | 'pdf' | 'audio' | 'text' | 'archive' | 'file';

const sourceLabels: Record<FileItem['sourceKind'], string> = {
  upload: 'Загружен',
  note: 'Из заметки',
  task: 'Из задачи',
  sandbox_report: 'Отчёт прогона',
  export: 'Экспорт',
};

const signalGroupLabels: Record<FileGroup, string> = {
  all: 'Все',
  documents: 'Документы',
  images: 'Изображения',
  audio: 'Аудио',
  data: 'JSON и данные',
  archives: 'Архивы',
  other: 'Другое',
};

const signalGroupIcons: Record<FileGroup, SignalIconName> = {
  all: 'folder',
  documents: 'fileText',
  images: 'image',
  audio: 'music',
  data: 'braces',
  archives: 'archive',
  other: 'file',
};

function previewKindOf(file: Pick<FileItem, 'name' | 'mimeType'>): SignalPreviewKind {
  const mime = file.mimeType.toLowerCase();
  const ext = extOf(file.name);
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('audio/')) return 'audio';
  if (
    ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) ||
    mime.includes('zip') ||
    mime.includes('rar')
  ) {
    return 'archive';
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    ['txt', 'json', 'csv', 'md', 'xml'].includes(ext)
  ) {
    return 'text';
  }
  return 'file';
}

function signalWaveBars(seed: number): ReactNode[] {
  const bars: ReactNode[] = [];
  for (let i = 0; i < 46; i += 1) {
    const h = 8 + ((i * 5 + seed * 7) % 13) * 2.2;
    bars.push(<i key={i} style={{ height: `${Math.round(h)}px` }} />);
  }
  return bars;
}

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
  const [uploadState, setUploadState] = useState<{
    active: boolean;
    name: string;
    progress: number;
  } | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [signalDeleteTarget, setSignalDeleteTarget] = useState<FileItem | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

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

  const signalUploadMutation = useMutation({
    mutationFn: async (list: File[]) => {
      for (let index = 0; index < list.length; index += 1) {
        const file = list[index];
        setUploadState({ active: true, name: file.name, progress: 8 });
        const started = Date.now();
        const tick = window.setInterval(() => {
          setUploadState((current) =>
            current && current.active
              ? { ...current, progress: Math.min(92, current.progress + 11) }
              : current,
          );
        }, 130);
        try {
          await fileToUpload(file);
          await holdMs(started, 700);
        } finally {
          window.clearInterval(tick);
        }
        setUploadState(null);
        invalidate();
      }
    },
    onError: (error) => {
      setUploadState(null);
      setUploadError(toRussianError(error, 'Не удалось сохранить файл'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (file: FileItem) => deleteFile(file.id),
    onSuccess: (_data, file) => {
      setPageError(null);
      setSignalDeleteTarget(null);
      if (previewId === file.id) setPreviewId(null);
      invalidate();
    },
    onError: (error) => {
      setPageError(toRussianError(error, 'Не удалось удалить файл'));
      setSignalDeleteTarget(null);
    },
  });

  const rows = files.data?.data ?? [];

  useEffect(() => {
    if (!signal || !previewId) {
      setPreviewUrl(null);
      setPreviewText(null);
      setPreviewLoading(false);
      setAudioPlaying(false);
      audioElRef.current?.pause();
      return;
    }
    const file = files.data?.data.find((item) => item.id === previewId);
    if (!file) return;
    const kind = previewKindOf(file);
    let cancelled = false;
    let objectUrl: string | null = null;
    setPreviewUrl(null);
    setPreviewText(null);
    setAudioPlaying(false);
    audioElRef.current?.pause();
    setPreviewLoading(true);

    if (kind === 'image' || kind === 'audio' || (kind === 'text' && file.sizeBytes <= 600_000)) {
      void fetch(`/api/v1/files/${previewId}/content`, { credentials: 'include' })
        .then(async (response) => {
          if (!response.ok) throw new Error('preview failed');
          const blob = await response.blob();
          if (cancelled) return;
          if (kind === 'image' || kind === 'audio') {
            objectUrl = URL.createObjectURL(blob);
            setPreviewUrl(objectUrl);
          } else {
            setPreviewText(await blob.text());
          }
        })
        .catch(() => {
          if (!cancelled) setPreviewText(null);
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    } else {
      setPreviewLoading(false);
    }

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      audioElRef.current?.pause();
    };
  }, [signal, previewId, files.data?.data]);

  useBodyScrollLock(signal && Boolean(previewId));
  useSignalKeyHandler(signal && Boolean(previewId) && !signalDeleteTarget, (event) => {
    if (event.key !== 'Escape') return false;
    setPreviewId(null);
    return true;
  });

  function changeSort(next: FileSort): void {
    if (next === sort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(next);
    setDirection('asc');
  }

  function toggleDirection(): void {
    setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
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

  function pickSignalFiles(list: File[]): void {
    if (!list.length) return;
    for (const file of list) {
      if (file.size > FILE_MAX_BYTES) {
        setUploadError(`Файл больше ${FILE_MAX_BYTES / (1024 * 1024)} МБ`);
        return;
      }
    }
    setUploadError(null);
    setPageError(null);
    setGroup('all');
    onSearch('');
    signalUploadMutation.mutate(list);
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
    if (signal) {
      setSignalDeleteTarget(file);
      return;
    }
    const confirmed = await confirm({
      title: 'Удалить файл?',
      description: `«${file.name}» будет удалён без возможности восстановления.`,
      confirmLabel: 'Удалить',
      cancelLabel: 'Отмена',
      variant: 'danger',
    });
    if (confirmed) deleteMutation.mutate(file);
  }

  function togglePreviewAudio(): void {
    if (!previewUrl) return;
    if (!audioElRef.current) {
      audioElRef.current = new Audio(previewUrl);
      audioElRef.current.onended = () => setAudioPlaying(false);
    }
    const el = audioElRef.current;
    if (audioPlaying) {
      el.pause();
      setAudioPlaying(false);
    } else {
      void el
        .play()
        .then(() => setAudioPlaying(true))
        .catch(() => setAudioPlaying(false));
    }
  }

  if (signal) {
    const groupCounts = fileGroupCounts(rows);
    const visibleRows = group === 'all' ? rows : rows.filter((file) => fileGroup(file) === group);
    const uploadBusy = signalUploadMutation.isPending;
    const controls = (
      <div className="ws-controls">
        <WorkspaceMenu
          label="Сортировка"
          signalIcon="sortAsc"
          icon={null}
          value={sort}
          options={[
            { value: 'updated' as const, label: 'По изменению' },
            { value: 'created' as const, label: 'По созданию' },
          ]}
          onChange={changeSort}
        />
        <button
          type="button"
          className="ws-icon-btn ws-dir-btn"
          data-dir={direction}
          aria-label={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
          title={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
          onClick={toggleDirection}
        >
          <SignalIcon name={direction === 'asc' ? 'sortAsc' : 'sortDesc'} size={15} />
        </button>
        <WorkspaceViewToggle value={view} onChange={setView} />
      </div>
    );

    const previewFile = previewId ? rows.find((file) => file.id === previewId) : null;
    const previewKind = previewFile ? previewKindOf(previewFile) : 'file';
    const activePreview = previewFile ?? null;

    return (
      <div className="fa-page ws-page ws-page-files">
        <WorkspaceHeader search={search} onSearch={onSearch} controls={controls} />
        <WorkspaceToolbar
          sectionTabs={sectionTabs}
          action={
            <button
              type="button"
              className="ws-btn primary"
              aria-label="Новый файл"
              disabled={uploadBusy}
              onClick={() => inputRef.current?.click()}
            >
              {uploadBusy ? (
                <span className="ws-spinner" />
              ) : (
                <SignalIcon name="upload" size={15} />
              )}
              <span>{uploadBusy ? 'Загружаю…' : 'Новый файл'}</span>
            </button>
          }
        />

        <input
          ref={inputRef}
          type="file"
          className="ws-hidden-input"
          multiple
          aria-label="Выбрать файл"
          tabIndex={-1}
          onChange={(event) => {
            const list = Array.from(event.target.files ?? []);
            event.target.value = '';
            pickSignalFiles(list);
          }}
        />

        <div className="ws-file-groups" role="group" aria-label="Группы файлов">
          {fileGroups.map((item) => (
            <button
              key={item.value}
              type="button"
              data-file-group={item.value}
              aria-pressed={group === item.value}
              onClick={() => setGroup(item.value)}
              className={`ws-group-pill ${group === item.value ? 'active' : ''}`}
            >
              <SignalIcon name={signalGroupIcons[item.value]} size={14} />
              <span>{item.label}</span>
              <em>{groupCounts[item.value]}</em>
            </button>
          ))}
        </div>

        {uploadError ? (
          <p className="ws-inline-error ws-files-error" role="alert">
            <SignalIcon name="warning" size={14} /> {uploadError}
          </p>
        ) : null}
        {pageError ? (
          <p className="ws-inline-error ws-files-error" role="alert">
            <SignalIcon name="warning" size={14} /> {pageError}
          </p>
        ) : null}

        {uploadBusy && uploadState?.active ? (
          <div className="ws-upload-strip" role="status">
            <div className="ws-upload-head">
              <SignalIcon name="upload" size={15} />
              <b>Загружаю {uploadState.name}…</b>
              <span>{uploadState.progress}%</span>
            </div>
            <div
              className="ws-progress"
              role="progressbar"
              aria-label="Загрузка файла"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={uploadState.progress}
            >
              <i style={{ width: `${uploadState.progress}%` }} />
            </div>
          </div>
        ) : null}

        {files.isPending ? (
          <div className="fa-empty ws-empty">
            <span>Загрузка файлов…</span>
          </div>
        ) : null}
        {files.isError ? (
          <div className="fa-empty ws-empty">
            <SignalIcon name="folder" size={22} />
            <b>Не удалось загрузить файлы</b>
            <span>{toRussianError(files.error, 'Не удалось загрузить файлы')}</span>
            <button type="button" className="ws-btn" onClick={() => void files.refetch()}>
              Повторить
            </button>
          </div>
        ) : null}

        {!files.isPending && !files.isError ? (
          <div
            className={`ws-files-drop ${dragActive ? 'drag-over' : ''}`}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              setDragActive(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              const list = Array.from(event.dataTransfer.files ?? []);
              pickSignalFiles(list);
            }}
          >
            {visibleRows.length === 0 ? (
              <div className="fa-empty ws-empty">
                <SignalIcon name="folder" size={22} />
                <b>{rows.length === 0 ? 'Файлов пока нет' : 'Файлов не найдено'}</b>
                <span>
                  {rows.length === 0
                    ? 'Загрузите первый файл кнопкой «Новый файл» или перетащите его сюда.'
                    : 'Измените запрос, группу или сортировку.'}
                </span>
              </div>
            ) : view === 'grid' ? (
              <div className="ws-files-grid">
                {visibleRows.map((file) => {
                  const fileGrp = fileGroup(file);
                  const pk = previewKindOf(file);
                  const dateShort = stampLabel(file.updatedAt);
                  return (
                    <article
                      key={file.id}
                      className={`ws-file-tile tone-${fileGrp}`}
                      data-file-id={file.id}
                      data-file-kind={fileGrp}
                      data-file-card
                    >
                      <div className="ws-file-tile-top">
                        <span className="ws-file-tile-ic">
                          <SignalIcon name={signalGroupIcons[fileGrp]} size={19} />
                        </span>
                        <span className="ws-file-tile-actions">
                          <button
                            type="button"
                            className="ws-icon-btn"
                            aria-label={`Открыть ${file.name}`}
                            title="Предпросмотр"
                            onClick={() => setPreviewId(file.id)}
                          >
                            <SignalIcon name="eye" size={14} />
                          </button>
                          <button
                            type="button"
                            className="ws-icon-btn"
                            aria-label={`Скачать ${file.name}`}
                            title="Скачать"
                            disabled={downloadingId === file.id}
                            onClick={() => void handleDownload(file)}
                          >
                            <SignalIcon name="download" size={14} />
                          </button>
                          <button
                            type="button"
                            className="ws-icon-btn danger"
                            aria-label={`Удалить ${file.name}`}
                            title="Удалить"
                            disabled={deleteMutation.isPending}
                            onClick={() => void handleDelete(file)}
                          >
                            <SignalIcon name="trash" size={14} />
                          </button>
                        </span>
                      </div>
                      <button
                        type="button"
                        className="ws-file-tile-main"
                        aria-label={`Открыть ${file.name}`}
                        onClick={() => setPreviewId(file.id)}
                      >
                        <span className="ws-file-tile-name" title={file.name}>
                          {signalTruncateFileName(file.name, 28)}
                        </span>
                        <span className="ws-file-tile-meta">
                          {fmtBytes(file.sizeBytes)} · {dateShort}
                        </span>
                        <span className={`ws-source-badge kind-${pk}`}>
                          {sourceLabels[file.sourceKind]}
                        </span>
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="ws-files-list">
                {visibleRows.map((file) => {
                  const fileGrp = fileGroup(file);
                  const pk = previewKindOf(file);
                  const dateShort = stampLabel(file.updatedAt);
                  return (
                    <article
                      key={file.id}
                      className="ws-file-row"
                      data-file-id={file.id}
                      data-file-kind={fileGrp}
                      data-file-card
                    >
                      <span className={`ws-file-row-ic tone-${fileGrp}`}>
                        <SignalIcon name={signalGroupIcons[fileGrp]} size={17} />
                      </span>
                      <button
                        type="button"
                        className="ws-file-row-main"
                        aria-label={`Открыть ${file.name}`}
                        onClick={() => setPreviewId(file.id)}
                      >
                        <span className="ws-file-row-line">
                          <span className="ws-file-row-name">{file.name}</span>
                          <span className={`ws-source-badge kind-${pk}`}>
                            {sourceLabels[file.sourceKind]}
                          </span>
                        </span>
                        <span className="ws-file-row-meta">
                          {fmtBytes(file.sizeBytes)} · {dateShort} · {signalGroupLabels[fileGrp]}
                        </span>
                      </button>
                      <span className="ws-row-actions">
                        <button
                          type="button"
                          className="ws-icon-btn"
                          aria-label={`Открыть ${file.name}`}
                          title="Предпросмотр"
                          onClick={() => setPreviewId(file.id)}
                        >
                          <SignalIcon name="eye" size={15} />
                        </button>
                        <button
                          type="button"
                          className="ws-icon-btn"
                          aria-label={`Скачать ${file.name}`}
                          title="Скачать"
                          disabled={downloadingId === file.id}
                          onClick={() => void handleDownload(file)}
                        >
                          <SignalIcon name="download" size={15} />
                        </button>
                        <button
                          type="button"
                          className="ws-icon-btn danger"
                          aria-label={`Удалить ${file.name}`}
                          title="Удалить"
                          disabled={deleteMutation.isPending}
                          onClick={() => void handleDelete(file)}
                        >
                          <SignalIcon name="trash" size={15} />
                        </button>
                      </span>
                    </article>
                  );
                })}
              </div>
            )}
            <div className="ws-files-drop-hint">
              <SignalIcon name="upload" size={13} />
              Перетащите файлы сюда, чтобы загрузить · до {FILE_MAX_BYTES / (1024 * 1024)} МБ
            </div>
          </div>
        ) : null}

        {activePreview
          ? createPortal(
              <div className="ws-layer ws-file-layer">
                <div className="ws-scrim" onClick={() => setPreviewId(null)} />
                <aside
                  className="ws-drawer ws-file-drawer"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="wsFileDrawerLabel"
                  tabIndex={-1}
                  data-ws-preview-kind={previewKind}
                >
                  <header className="ws-drawer-head ws-file-head">
                    <div className="ws-file-head-copy">
                      <div className="ws-drawer-eyebrow">
                        <span className="eyebrow" id="wsFileDrawerLabel">
                          Файл
                        </span>
                        <span className={`ws-source-badge kind-${previewKind}`}>
                          {sourceLabels[activePreview.sourceKind]}
                        </span>
                      </div>
                      <h2 className="ws-file-title" title={activePreview.name}>
                        {activePreview.name}
                      </h2>
                    </div>
                    <div className="ws-drawer-head-actions">
                      <button
                        type="button"
                        className="ws-icon-btn ws-drawer-x"
                        aria-label="Закрыть"
                        title="Закрыть"
                        onClick={() => setPreviewId(null)}
                      >
                        <SignalIcon name="close" size={17} />
                      </button>
                    </div>
                  </header>
                  <div className="ws-drawer-body ws-scroll-region">
                    <div className={`ws-file-preview kind-${previewKind}`}>
                      {previewKind === 'image' ? (
                        previewUrl ? (
                          <div className="ws-prev-image">
                            <img src={previewUrl} alt={activePreview.name} />
                          </div>
                        ) : (
                          <div className="ws-prev-fallback">
                            <SignalIcon name="image" size={34} />
                            <b>Предпросмотр изображения</b>
                            <span>
                              {previewLoading
                                ? 'Загружаю изображение…'
                                : 'Не удалось загрузить предпросмотр — скачайте оригинал.'}
                            </span>
                          </div>
                        )
                      ) : null}
                      {previewKind === 'pdf' ? (
                        <div className="ws-pdf-mock">
                          <div className="ws-pdf-page">
                            <span className="ws-pdf-mark">PDF</span>
                            <div className="ws-pdf-lines">
                              <i />
                              <i />
                              <i className="short" />
                              <i />
                              <i />
                              <i className="mid" />
                              <i />
                              <i className="short" />
                            </div>
                            <div className="ws-pdf-foot">
                              {signalTruncateFileName(activePreview.name, 28)}
                            </div>
                          </div>
                          <div className="ws-pdf-meta">
                            <b>PDF-документ</b>
                            <span>Скачайте оригинал, чтобы открыть файл</span>
                          </div>
                        </div>
                      ) : null}
                      {previewKind === 'text' ? (
                        <div className="ws-code-wrap">
                          <div className="ws-code-head">
                            <SignalIcon name="braces" size={14} />
                            <span>
                              {(extOf(activePreview.name) || 'txt').toUpperCase()} · текстовый
                              просмотр
                            </span>
                          </div>
                          <pre className="ws-code">
                            {previewText ??
                              (previewLoading
                                ? 'Загрузка…'
                                : 'Текстовое содержимое недоступно — скачайте оригинал.')}
                          </pre>
                        </div>
                      ) : null}
                      {previewKind === 'audio' ? (
                        <div className={`ws-audio-preview ${audioPlaying ? 'playing' : ''}`}>
                          <div className="ws-audio-preview-top">
                            <SignalIcon name="music" size={20} />
                            <div>
                              <b>{activePreview.name}</b>
                              <span>аудио · воспроизведение</span>
                            </div>
                          </div>
                          <div className="ws-audio-wave big" aria-hidden="true">
                            {signalWaveBars(3)}
                          </div>
                          <div className="ws-audio-progress big">
                            <i style={{ animationDuration: '60s' }} />
                          </div>
                          <button
                            type="button"
                            className="ws-btn soft ws-file-audio-play"
                            aria-label={audioPlaying ? 'Пауза' : 'Воспроизвести аудио'}
                            title={audioPlaying ? 'Пауза' : 'Воспроизвести'}
                            disabled={!previewUrl}
                            onClick={togglePreviewAudio}
                          >
                            <SignalIcon name={audioPlaying ? 'pause' : 'play'} size={15} />
                            <span>{audioPlaying ? 'Пауза' : 'Воспроизвести'}</span>
                          </button>
                        </div>
                      ) : null}
                      {previewKind === 'archive' || previewKind === 'file' ? (
                        <div className="ws-prev-fallback">
                          <SignalIcon
                            name={previewKind === 'archive' ? 'archive' : 'file'}
                            size={34}
                          />
                          <b>Предпросмотр недоступен</b>
                          <span>
                            Для этого типа файла превью не предусмотрен — можно скачать оригинал.
                          </span>
                        </div>
                      ) : null}
                    </div>
                    <div className="ws-meta-grid">
                      {[
                        [
                          'Тип / MIME',
                          `${(extOf(activePreview.name) || 'file').toUpperCase()} · ${activePreview.mimeType}`,
                        ],
                        ['Размер', fmtBytes(activePreview.sizeBytes)],
                        ['Дата', stampLabel(activePreview.updatedAt)],
                        ['Источник', sourceLabels[activePreview.sourceKind]],
                        ['Группа', signalGroupLabels[fileGroup(activePreview)]],
                        ['Создан', stampLabel(activePreview.createdAt)],
                      ].map(([label, value]) => (
                        <div key={label} className="ws-meta-cell">
                          <span>{label}</span>
                          <b title={value}>{value}</b>
                        </div>
                      ))}
                    </div>
                    <p className="ws-file-demo-note">
                      <SignalIcon name="info" size={13} /> Файл хранится на сервере Nexter.
                    </p>
                  </div>
                  <footer className="ws-drawer-foot ws-file-foot">
                    <button
                      type="button"
                      className="ws-btn danger-ghost"
                      disabled={deleteMutation.isPending}
                      onClick={() => setSignalDeleteTarget(activePreview)}
                    >
                      <SignalIcon name="trash" size={15} />
                      <span>Удалить</span>
                    </button>
                    <button
                      type="button"
                      className="ws-btn primary"
                      disabled={downloadingId === activePreview.id}
                      onClick={() => void handleDownload(activePreview)}
                    >
                      <SignalIcon name="download" size={15} />
                      <span>Скачать</span>
                    </button>
                  </footer>
                </aside>
              </div>,
              document.body,
            )
          : null}

        <SignalConfirm
          open={Boolean(signalDeleteTarget)}
          title="Удалить файл?"
          description={`«${signalDeleteTarget?.name ?? ''}» будет удалён без возможности восстановления.`}
          confirmLabel="Удалить"
          cancelLabel="Отмена"
          busy={deleteMutation.isPending}
          error={pageError}
          onConfirm={() => {
            if (signalDeleteTarget) deleteMutation.mutate(signalDeleteTarget);
          }}
          onCancel={() => setSignalDeleteTarget(null)}
        />
      </div>
    );
  }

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
                'ui-filter-tab inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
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
                  'ui-filter-count rounded-full px-1.5 text-[10px] tabular-nums',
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
