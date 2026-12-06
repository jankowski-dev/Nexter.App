import { InfoHint } from '@/components/ui/card';
import { useRef } from 'react';
import { CheckIcon, FileIcon, FolderDownIcon, PaperclipIcon } from '@/components/ui/icons';
import { useStudioDesign } from '@/lib/design';
import {
  MAX_TASK_ATTACHMENTS,
  TASK_ATTACHMENT_ACCEPT,
  formatBytes,
  isImageMime,
} from '@/lib/attachments';

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

export type AudioAttachmentItem = AttachmentItem;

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
  emptyText = 'Пока нет файлов — прикрепите PDF, таблицу, архив или изображение.',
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
  onSaveToFiles?: (item: T) => void;
  onSaveAudioToFiles?: (item: AudioAttachmentItem) => void;
  savingToFilesId?: string | null;
  savedToFilesIds?: ReadonlySet<string>;
  saveToFilesError?: string | null;
  className?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const studio = useStudioDesign();
  const images = items.filter((item) => isImageMime(item.mimeType));
  const files = items.filter((item) => !isImageMime(item.mimeType));

  return (
    <div
      className={`border border-dashed p-3 ${
        studio
          ? 'rounded-2xl border-[#e6e0ff] bg-[#faf9ff]'
          : 'rounded-xl border-zinc-300 bg-zinc-50/70'
      } ${editable && !adding && items.length < maxItems ? 'cursor-pointer' : ''} ${className}`}
      onClick={() => {
        if (!editable || adding || items.length >= maxItems) return;
        fileRef.current?.click();
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              studio
                ? 'border-[#e6e0ff] bg-[#f1edff] text-[#6d4aff]'
                : 'border-zinc-200 bg-white text-emerald-700'
            }`}
          >
            <PaperclipIcon />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <div className="text-sm font-medium text-zinc-800">{title}</div>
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

      {adding ? (
        <div
          role="progressbar"
          aria-label="Загрузка файлов"
          className="mt-3 h-3 overflow-hidden rounded-full bg-zinc-200"
        >
          <div
            className={`upload-progress h-full w-2/3 rounded-full ${
              studio ? 'bg-[#6d4aff]' : 'bg-emerald-500'
            }`}
          />
        </div>
      ) : null}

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
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {images.map((image) => (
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
                  <img src={image.dataUrl} alt={image.name} className="h-24 w-full object-cover" />
                </button>
              ) : (
                <img src={image.dataUrl} alt={image.name} className="h-24 w-full object-cover" />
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
              {onSaveToFiles ? (
                <button
                  type="button"
                  aria-label={`Сохранить ${image.name} в Файлы`}
                  title="Сохранить в Файлы"
                  className="absolute bottom-1 right-1 rounded bg-white/90 p-1 text-zinc-700 shadow hover:text-[#6d4aff] disabled:opacity-60"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSaveToFiles(image);
                  }}
                  disabled={
                    adding ||
                    savingToFilesId === image.id ||
                    Boolean(savedToFilesIds?.has(image.id))
                  }
                >
                  {savedToFilesIds?.has(image.id) ? (
                    <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <FolderDownIcon className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {files.length > 0 ? (
        <div className="mt-2 space-y-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-white/80 px-3 py-2 text-sm text-zinc-700"
            >
              <FileIcon className="h-4 w-4 shrink-0" />
              <a
                href={file.dataUrl}
                download={file.name}
                onClick={(event) => event.stopPropagation()}
                className="min-w-0 flex-1 truncate hover:text-emerald-800"
              >
                {file.name}
              </a>
              <span className="shrink-0 text-xs text-zinc-500">{formatBytes(file.sizeBytes)}</span>
              {onSaveToFiles ? (
                <button
                  type="button"
                  aria-label={`Сохранить ${file.name} в Файлы`}
                  title="Сохранить в Файлы"
                  className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-[#6d4aff] disabled:opacity-60"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSaveToFiles(file);
                  }}
                  disabled={
                    adding || savingToFilesId === file.id || Boolean(savedToFilesIds?.has(file.id))
                  }
                >
                  {savedToFilesIds?.has(file.id) ? (
                    <CheckIcon className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <FolderDownIcon className="h-4 w-4" />
                  )}
                </button>
              ) : null}
              {editable && onRemove ? (
                <button
                  type="button"
                  aria-label={`Удалить ${file.name}`}
                  className="text-zinc-500 hover:text-red-700"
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
              <a
                className="mt-2 inline-block text-xs text-emerald-800 hover:underline"
                href={item.dataUrl}
                download={item.name}
                onClick={(event) => event.stopPropagation()}
              >
                Скачать оригинал
              </a>
              {onSaveAudioToFiles ? (
                <button
                  type="button"
                  className="ml-3 mt-2 inline-flex items-center gap-1 text-xs text-[#6d4aff] hover:underline disabled:opacity-60"
                  onClick={() => onSaveAudioToFiles(item)}
                  disabled={savingToFilesId === item.id || Boolean(savedToFilesIds?.has(item.id))}
                >
                  {savedToFilesIds?.has(item.id) ? (
                    <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <FolderDownIcon className="h-3.5 w-3.5" />
                  )}
                  Сохранить в Файлы
                </button>
              ) : null}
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

      {saveToFilesError ? (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {saveToFilesError}
        </p>
      ) : null}
    </div>
  );
}
