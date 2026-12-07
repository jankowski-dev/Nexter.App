import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/card';
import {
  CheckIcon,
  DownloadIcon,
  FileIcon,
  FolderDownIcon,
  PaperclipIcon,
} from '@/components/ui/icons';
import { useStudioDesign } from '@/lib/design';
import { pluralizeRu } from '@/lib/format';
import { useMediaQuery } from '@/lib/use-media-query';
import {
  MAX_TASK_ATTACHMENTS,
  TASK_ATTACHMENT_ACCEPT,
  formatBytes,
  isImageMime,
} from '@/lib/attachments';
import { zip } from 'fflate';
import { useRef, useState } from 'react';

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

export type AudioAttachmentItem = AttachmentItem;
type DownloadStage = 'idle' | 'archiving' | 'linking' | 'downloading';
const MIN_STAGE_MS = 1500;

function dataUrlBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function holdStage(startedAt: number): Promise<void> {
  const remaining = MIN_STAGE_MS - (Date.now() - startedAt);
  if (remaining > 0) await delay(remaining);
}

function downloadDirect(item: AttachmentItem): void {
  const link = document.createElement('a');
  link.href = item.dataUrl;
  link.download = item.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let index = 2;
  let candidate = `${base}-${index}${extension}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${base}-${index}${extension}`;
  }
  used.add(candidate);
  return candidate;
}

function zipImages(images: readonly AttachmentItem[]): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const image of images) {
    files[uniqueName(image.name, used)] = dataUrlBytes(image.dataUrl);
  }
  return new Promise((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) => {
      if (error) reject(error);
      else resolve(data);
    });
  });
}

/**
 * Shared attachment panel for Notes and Tasks. The same dashed card, add
 * button, image thumbnails, file download cards and empty state stay in sync
 * across both modules.
 */
export function AttachmentsPanel<T extends AttachmentItem>({
  items,
  audio = [],
  maxItems = MAX_TASK_ATTACHMENTS,
  accept = TASK_ATTACHMENT_ACCEPT,
  editable,
  adding = false,
  title = 'Файлы',
  description = 'До 5 файлов, до 1,5 МБ. PDF, таблицы, архивы и изображения.',
  emptyText = 'Прикреплённых файлов нет',
  onFiles,
  onRemove,
  onOpenImage,
  onSaveToFiles,
  onSaveAudioToFiles,
  savingToFilesId = null,
  savedToFilesIds,
  saveToFilesError = null,
  className = '',
}: {
  items: readonly T[];
  audio?: readonly AudioAttachmentItem[];
  maxItems?: number;
  accept?: string;
  editable: boolean;
  adding?: boolean;
  title?: string;
  description?: string;
  emptyText?: string;
  onFiles: (files: FileList | null) => void;
  onRemove?: (item: T) => void;
  onOpenImage?: (item: T) => void;
  onSaveToFiles?: (item: T) => void | Promise<void>;
  onSaveAudioToFiles?: (item: AudioAttachmentItem) => void | Promise<void>;
  savingToFilesId?: string | null;
  savedToFilesIds?: ReadonlySet<string>;
  saveToFilesError?: string | null;
  className?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const studio = useStudioDesign();
  const wide = useMediaQuery('(min-width: 640px)');
  const [expanded, setExpanded] = useState(false);
  const [downloadStage, setDownloadStage] = useState<DownloadStage>('idle');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  const images = items.filter((item) => isImageMime(item.mimeType));
  const files = items.filter((item) => !isImageMime(item.mimeType));
  const capacity = wide ? 5 : 3;
  const overflow = images.length > capacity;
  const visibleImages = expanded || !overflow ? images : images.slice(0, capacity - 1);
  const hiddenImages = images.length - visibleImages.length;
  const allImagesSaved =
    images.length > 0 && images.every((image) => Boolean(savedToFilesIds?.has(image.id)));

  const downloadLabel =
    downloadStage === 'archiving'
      ? 'Архивирую…'
      : downloadStage === 'linking'
        ? 'Создаю ссылку…'
        : downloadStage === 'downloading'
          ? 'Скачиваю…'
          : 'Скачать оригинал';

  async function downloadImages(): Promise<void> {
    if (images.length === 0 || downloadStage !== 'idle') return;
    setDownloadError(null);
    if (images.length === 1) {
      downloadDirect(images[0]);
      return;
    }

    setDownloadStage('archiving');
    const archivingStarted = Date.now();
    try {
      const archive = await zipImages(images);
      await holdStage(archivingStarted);
      setDownloadStage('linking');
      const linkingStarted = Date.now();
      await nextFrame();
      await holdStage(linkingStarted);
      const url = URL.createObjectURL(
        new Blob(
          [
            archive.buffer.slice(
              archive.byteOffset,
              archive.byteOffset + archive.byteLength,
            ) as ArrayBuffer,
          ],
          {
            type: 'application/zip',
          },
        ),
      );
      setDownloadStage('downloading');
      const downloadingStarted = Date.now();
      await nextFrame();
      const link = document.createElement('a');
      link.href = url;
      link.download = 'photos.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      await holdStage(downloadingStarted);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError('Не удалось собрать архив с фото.');
    } finally {
      setDownloadStage('idle');
    }
  }

  async function saveImages(): Promise<void> {
    if (!onSaveToFiles || savingAll || adding) return;
    setSavingAll(true);
    try {
      for (const image of images) {
        if (savedToFilesIds?.has(image.id)) continue;
        await onSaveToFiles(image);
      }
    } finally {
      setSavingAll(false);
    }
  }

  return (
    <div
      className={`relative overflow-hidden border border-dashed p-3 ${
        studio
          ? 'rounded-2xl border-[#e6e0ff] bg-[#faf9ff]'
          : 'rounded-xl border-zinc-300 bg-zinc-50/70'
      } ${editable && !adding && items.length < maxItems ? 'cursor-pointer' : ''} ${className}`}
      onClick={() => {
        if (!editable || adding || items.length >= maxItems) return;
        fileRef.current?.click();
      }}
    >
      {adding ? (
        <div
          role="progressbar"
          aria-label="Загрузка файлов"
          className={`pointer-events-none absolute inset-0 ${
            studio ? 'bg-[#6d4aff]/10' : 'bg-emerald-500/10'
          }`}
        />
      ) : null}

      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                studio
                  ? 'border-[#e6e0ff] bg-[#f1edff] text-[#6d4aff]'
                  : 'border-zinc-200 bg-white text-emerald-700'
              }`}
            >
              <PaperclipIcon />
            </span>
            <div className="min-w-0">
              <div className="flex h-6 items-center gap-1.5">
                <div className="text-sm font-medium leading-none text-zinc-800">{title}</div>
                <span
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <InfoHint text={description} />
                </span>
              </div>
            </div>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept={accept}
          multiple
          className="hidden"
          aria-label="Загрузить файлы"
          onChange={(event) => {
            onFiles(event.target.files);
            event.target.value = '';
          }}
        />

        {images.length > 0 ? (
          <>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {visibleImages.map((image) => (
                <div
                  key={image.id}
                  className="relative overflow-hidden rounded-lg border border-zinc-200 bg-white"
                >
                  {onOpenImage ? (
                    <button
                      type="button"
                      className="block w-full"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenImage(image);
                      }}
                    >
                      <img
                        src={image.dataUrl}
                        alt={image.name}
                        className="h-24 w-full object-cover"
                      />
                    </button>
                  ) : (
                    <img
                      src={image.dataUrl}
                      alt={image.name}
                      className="h-24 w-full object-cover"
                    />
                  )}
                  {editable && onRemove ? (
                    <button
                      type="button"
                      aria-label={`Удалить ${image.name}`}
                      className="absolute right-1 top-1 rounded bg-white/90 px-1.5 py-0.5 text-xs text-zinc-700 shadow hover:text-red-700"
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemove(image);
                      }}
                      disabled={adding}
                    >
                      ✕
                    </button>
                  ) : null}
                </div>
              ))}
              {hiddenImages > 0 ? (
                <button
                  type="button"
                  className="flex h-24 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-white/80 px-1 text-center text-xs text-zinc-600 transition hover:border-[#c4b5fd] hover:text-[#5b21b6]"
                  onClick={(event) => {
                    event.stopPropagation();
                    setExpanded(true);
                  }}
                >
                  <span className="text-lg font-semibold">+{hiddenImages}</span>
                  <span>{pluralizeRu(hiddenImages, 'файл', 'файла', 'файлов')}</span>
                </button>
              ) : null}
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                className="h-8 px-2.5 text-xs"
                onClick={(event) => {
                  event.stopPropagation();
                  void downloadImages();
                }}
                disabled={adding || downloadStage !== 'idle'}
              >
                <DownloadIcon className="h-4 w-4" />
                {downloadLabel}
              </Button>
              {onSaveToFiles ? (
                <Button
                  variant="secondary"
                  className="h-8 px-2.5 text-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    void saveImages();
                  }}
                  disabled={adding || savingAll || allImagesSaved}
                >
                  {allImagesSaved ? (
                    <CheckIcon className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <FolderDownIcon className="h-4 w-4" />
                  )}
                  {allImagesSaved ? 'Сохранено' : savingAll ? 'Сохраняю…' : 'Сохранить в Файлы'}
                </Button>
              ) : null}
              {expanded && overflow ? (
                <Button
                  variant="ghost"
                  className="h-8 px-2.5 text-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    setExpanded(false);
                  }}
                >
                  Свернуть
                </Button>
              ) : null}
            </div>
          </>
        ) : null}

        {files.length > 0 ? (
          <div className="mt-2 space-y-2">
            {files.map((file) => (
              <div
                key={file.id}
                className="rounded-lg border border-zinc-200 bg-white/80 p-2 text-sm text-zinc-700"
              >
                <div className="flex items-center gap-2">
                  <FileIcon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {formatBytes(file.sizeBytes)}
                  </span>
                  {editable && onRemove ? (
                    <button
                      type="button"
                      aria-label={`Удалить ${file.name}`}
                      className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-red-700"
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemove(file);
                      }}
                      disabled={adding}
                    >
                      ✕
                    </button>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="h-8 px-2.5 text-xs"
                    onClick={(event) => {
                      event.stopPropagation();
                      downloadDirect(file);
                    }}
                    disabled={adding}
                  >
                    <DownloadIcon className="h-4 w-4" />
                    Скачать оригинал
                  </Button>
                  {onSaveToFiles ? (
                    <Button
                      variant="secondary"
                      className="h-8 px-2.5 text-xs"
                      onClick={(event) => {
                        event.stopPropagation();
                        void onSaveToFiles(file);
                      }}
                      disabled={
                        adding ||
                        savingToFilesId === file.id ||
                        Boolean(savedToFilesIds?.has(file.id))
                      }
                    >
                      {savedToFilesIds?.has(file.id) ? (
                        <CheckIcon className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <FolderDownIcon className="h-4 w-4" />
                      )}
                      {savedToFilesIds?.has(file.id) ? 'Сохранено' : 'Сохранить в Файлы'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {audio.length > 0 ? (
          <div className="mt-3 space-y-2">
            {audio.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-zinc-200 bg-white p-3"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
                  <span className="min-w-0 truncate font-medium text-zinc-800">{item.name}</span>
                  <span>{formatBytes(item.sizeBytes)}</span>
                </div>
                <audio controls src={item.dataUrl} className="mt-2 h-9 w-full" />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="h-8 px-2.5 text-xs"
                    onClick={() => downloadDirect(item)}
                    disabled={adding}
                  >
                    <DownloadIcon className="h-4 w-4" />
                    Скачать оригинал
                  </Button>
                  {onSaveAudioToFiles ? (
                    <Button
                      variant="secondary"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => void onSaveAudioToFiles(item)}
                      disabled={
                        savingToFilesId === item.id || Boolean(savedToFilesIds?.has(item.id))
                      }
                    >
                      {savedToFilesIds?.has(item.id) ? (
                        <CheckIcon className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <FolderDownIcon className="h-4 w-4" />
                      )}
                      {savedToFilesIds?.has(item.id) ? 'Сохранено' : 'Сохранить в Файлы'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {items.length === 0 && audio.length === 0 ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-dashed border-zinc-200 bg-white/70 px-3 py-2 text-xs text-zinc-500">
            <FileIcon className="h-4 w-4 shrink-0" />
            {emptyText}
          </div>
        ) : null}

        {downloadError ? (
          <p className="mt-2 text-xs text-red-700" role="alert">
            {downloadError}
          </p>
        ) : null}
        {saveToFilesError ? (
          <p className="mt-2 text-xs text-red-700" role="alert">
            {saveToFilesError}
          </p>
        ) : null}
      </div>
    </div>
  );
}
