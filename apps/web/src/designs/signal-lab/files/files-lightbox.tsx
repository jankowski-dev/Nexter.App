import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { FileItem } from '@nexter/contracts';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { mapInlineError } from '@/features/files/files-v2-data';
import { FilesLineIcon } from './files-icons';
import {
  canInlinePreview,
  fileKind,
  formatFileDate,
  formatStorageBytes,
  kindClass,
  kindLabel,
  kindLineIcon,
  sourceLabel,
} from './files-model';

export function stepIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

function renderOverlay(content: ReactNode): ReactNode {
  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}

function useEscapeClose(onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);
}

function useOverlayFocus(): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => {
      const closeButton = document.querySelector<HTMLElement>('[data-overlay-focus]');
      closeButton?.focus({ preventScroll: true });
    }, 30);
    return () => {
      window.clearTimeout(timer);
      const previous = previousFocusRef.current;
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
}

export interface LightboxProps {
  images: readonly FileItem[];
  index: number;
  imageUrl: (file: FileItem) => string;
  folderLabelOf: (file: FileItem) => string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

export function Lightbox({
  images,
  index,
  imageUrl,
  folderLabelOf,
  onIndexChange,
  onClose,
}: LightboxProps) {
  useBodyScrollLock(images.length > 0);
  useEscapeClose(onClose);
  useOverlayFocus();
  const length = images.length;
  const safeIndex = length > 0 ? Math.max(0, Math.min(length - 1, index)) : 0;
  const file = images[safeIndex];

  useEffect(() => {
    if (length === 0 || typeof Image === 'undefined') return;
    for (const delta of [-1, 1]) {
      const neighbor = images[stepIndex(safeIndex, delta, length)];
      if (neighbor) {
        const preload = new Image();
        preload.src = imageUrl(neighbor);
      }
    }
  }, [images, safeIndex, length, imageUrl]);

  useEffect(() => {
    if (length === 0) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onIndexChange(stepIndex(safeIndex, 1, length));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onIndexChange(stepIndex(safeIndex, -1, length));
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [length, safeIndex, onIndexChange]);

  if (!file) return null;

  return renderOverlay(
    <div
      className="fl-lightbox is-open"
      data-testid="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр изображений"
      data-index={safeIndex}
    >
      <div className="fl-lb-top">
        <div className="fl-lb-id">
          <span className="lico">
            <FilesLineIcon name="image" size={18} />
          </span>
          <div>
            <h3 data-testid="lightbox-name">{file.name}</h3>
            <p data-testid="lightbox-meta">
              {folderLabelOf(file)} · {formatStorageBytes(file.sizeBytes)} ·{' '}
              {formatFileDate(file.updatedAt)}
            </p>
          </div>
        </div>
        <div className="fl-lb-tools">
          <span className="fl-lb-tag">Просмотр изображения</span>
          <button
            type="button"
            className="fl-lb-round"
            data-testid="lightbox-close"
            data-overlay-focus
            aria-label="Закрыть просмотр"
            onClick={onClose}
          >
            <FilesLineIcon name="x" size={20} />
          </button>
        </div>
      </div>
      <div
        className="fl-lb-stage"
        data-lb-stage
        onClick={(event) => {
          const target = event.target as HTMLElement;
          if (!target.closest('img,button')) onClose();
        }}
      >
        <button
          type="button"
          className="fl-lb-nav prev"
          data-testid="lightbox-prev"
          aria-label="Предыдущее изображение"
          onClick={() => onIndexChange(stepIndex(safeIndex, -1, length))}
        >
          <FilesLineIcon name="chevronLeft" size={22} />
        </button>
        <figure className="fl-lb-figure">
          <img
            className="fl-lb-img"
            data-testid="lightbox-img"
            src={imageUrl(file)}
            alt={file.name}
          />
        </figure>
        <button
          type="button"
          className="fl-lb-nav next"
          data-testid="lightbox-next"
          aria-label="Следующее изображение"
          onClick={() => onIndexChange(stepIndex(safeIndex, 1, length))}
        >
          <FilesLineIcon name="chevronRight" size={22} />
        </button>
      </div>
      <div className="fl-lb-bottom">
        <span className="fl-lb-count" data-testid="lightbox-counter">
          {safeIndex + 1} / {length}
        </span>
        <div className="fl-lb-dots" data-lb-dots>
          {images.map((image, dotIndex) => (
            <button
              key={image.id}
              type="button"
              className={`fl-lb-dot${dotIndex === safeIndex ? ' is-active' : ''}`}
              data-dot={dotIndex}
              aria-label={`Изображение ${dotIndex + 1}: ${image.name}`}
              onClick={() => onIndexChange(dotIndex)}
            />
          ))}
        </div>
      </div>
      <div className="fl-lb-hint">
        <kbd>←</kbd> <kbd>→</kbd> листать · <kbd>Esc</kbd> закрыть
      </div>
    </div>,
  );
}

const TEXT_PREVIEW_LIMIT = 600 * 1024;

export function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2) ?? raw;
  } catch {
    return raw;
  }
}

export interface QuickPreviewProps {
  file: FileItem;
  folderLabel: string;
  inlineUrl: string;
  loadText: (id: string) => Promise<string>;
  onDownload: (file: FileItem) => void;
  onClose: () => void;
}

export function QuickPreview({
  file,
  folderLabel,
  inlineUrl,
  loadText,
  onDownload,
  onClose,
}: QuickPreviewProps) {
  const titleId = useId();
  const kind = fileKind(file);
  const isTextual = kind === 'text' || kind === 'json';
  const canInline = canInlinePreview(file);
  const [text, setText] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isTextual && file.sizeBytes <= TEXT_PREVIEW_LIMIT);

  useBodyScrollLock(true);
  useEscapeClose(onClose);
  useOverlayFocus();

  useEffect(() => {
    if (!isTextual || file.sizeBytes > TEXT_PREVIEW_LIMIT) return;
    let cancelled = false;
    setLoading(true);
    setTextError(null);
    loadText(file.id)
      .then((raw) => {
        if (cancelled) return;
        setText(kind === 'json' ? prettyJson(raw) : raw);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setTextError(mapInlineError(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file.id, file.sizeBytes, isTextual, kind, loadText]);

  const tooLarge = isTextual && file.sizeBytes > TEXT_PREVIEW_LIMIT;
  const unsupported = !isTextual && (!canInline || (kind !== 'audio' && kind !== 'video'));

  let stage: ReactNode;
  if (isTextual) {
    if (tooLarge) {
      stage = (
        <div className="fl-preview-stage">
          <div className="fl-preview-unsupported">
            <span className="bigico">
              <FilesLineIcon name={kindLineIcon(kind)} size={26} />
            </span>
            <div>Файл слишком большой для предпросмотра — скачайте</div>
          </div>
        </div>
      );
    } else if (loading) {
      stage = (
        <pre className="fl-preview-stage text" data-testid="preview-text">
          Загрузка…
        </pre>
      );
    } else if (textError) {
      stage = (
        <div className="fl-preview-stage">
          <div className="fl-preview-unsupported" role="alert">
            <span className="bigico">
              <FilesLineIcon name={kindLineIcon(kind)} size={26} />
            </span>
            <div>{textError}</div>
          </div>
        </div>
      );
    } else {
      stage = (
        <pre className="fl-preview-stage text" data-testid="preview-text">
          {text ?? ''}
        </pre>
      );
    }
  } else if (kind === 'audio' && canInline) {
    stage = (
      <div className="fl-preview-stage media">
        <audio
          className="fl-media"
          controls
          src={inlineUrl}
          preload="metadata"
          data-testid="preview-audio"
        />
      </div>
    );
  } else if (kind === 'video' && canInline) {
    stage = (
      <div className="fl-preview-stage media">
        <video
          className="fl-media"
          controls
          src={inlineUrl}
          preload="metadata"
          data-testid="preview-video"
        />
      </div>
    );
  } else {
    stage = (
      <div className="fl-preview-stage">
        <div className="fl-preview-unsupported">
          <span className="bigico">
            <FilesLineIcon name={kindLineIcon(kind)} size={26} />
          </span>
          <div>
            <b>{kindLabel(kind)}</b> · предпросмотр недоступен в браузере
            <br />
            Файл можно скачать или открыть в связанном приложении.
          </div>
        </div>
      </div>
    );
  }

  const showUnsupportedNote = unsupported && canInline;

  return renderOverlay(
    <div
      className="fl-scrim"
      data-testid="modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="fl-modal fl-preview"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="quick-preview"
      >
        <div className="fl-modal-head">
          <span className={`fl-modal-ico ${kindClass(kind)}`}>
            <FilesLineIcon name={kindLineIcon(kind)} size={19} />
          </span>
          <div className="fl-modal-title">
            <h3 id={titleId}>{file.name}</h3>
            <p data-testid="quick-preview-meta">
              {kindLabel(kind)} · {formatStorageBytes(file.sizeBytes)} ·{' '}
              {formatFileDate(file.updatedAt)}
            </p>
          </div>
          <button
            type="button"
            className="fl-iconbtn fl-modal-x"
            data-overlay-focus
            aria-label="Закрыть"
            onClick={onClose}
          >
            <FilesLineIcon name="x" size={18} />
          </button>
        </div>
        <div className="fl-preview-body">
          {stage}
          <div className="fl-preview-meta">
            <span>
              Папка: <b>{folderLabel}</b>
            </span>
            <span>
              Источник: <b>{sourceLabel(file.sourceKind)}</b>
            </span>
            {showUnsupportedNote ? (
              <span data-testid="preview-unsupported">Предпросмотр недоступен — скачайте файл</span>
            ) : null}
          </div>
        </div>
        <div className="fl-modal-foot">
          <button type="button" className="fl-btn" onClick={onClose}>
            Закрыть
          </button>
          <button
            type="button"
            className="fl-btn"
            data-testid="preview-download"
            onClick={() => onDownload(file)}
          >
            <FilesLineIcon name="download" size={14} /> Скачать
          </button>
        </div>
      </div>
    </div>,
  );
}
