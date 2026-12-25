import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SignalIcon } from './signal-icons';

type KeyHandler = (event: KeyboardEvent) => boolean | void;

const keyStack: KeyHandler[] = [];
let keyListenerInstalled = false;

function installKeyListener(): void {
  if (keyListenerInstalled || typeof window === 'undefined') return;
  keyListenerInstalled = true;
  window.addEventListener(
    'keydown',
    (event) => {
      const handler = keyStack[keyStack.length - 1];
      if (!handler) return;
      const handled = handler(event);
      if (handled !== false) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}

/** Stack-aware keyboard handler for Signal overlays (only the top layer reacts). */
export function useSignalKeyHandler(active: boolean, handler: KeyHandler): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    if (!active) return;
    installKeyListener();
    const entry: KeyHandler = (event) => handlerRef.current(event);
    keyStack.push(entry);
    return () => {
      const index = keyStack.lastIndexOf(entry);
      if (index >= 0) keyStack.splice(index, 1);
    };
  }, [active]);
}

export function SignalConfirm({
  open,
  title,
  description,
  confirmLabel = 'Удалить',
  cancelLabel = 'Отмена',
  danger = true,
  busy = false,
  error,
  confirmAriaLabel,
  cancelAriaLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  confirmAriaLabel?: string;
  cancelAriaLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useBodyScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => cancelRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);
  useSignalKeyHandler(open, (event) => {
    if (event.key === 'Escape') {
      if (busy) return true;
      onCancel();
      return true;
    }
    if (event.key === 'Tab') {
      const panel = panelRef.current;
      if (!panel) return false;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return true;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          last.focus();
          return true;
        }
      } else if (active === last || !panel.contains(active)) {
        first.focus();
        return true;
      }
    }
    return false;
  });

  if (!open) return null;

  return createPortal(
    <div className="ws-confirm-layer">
      <div
        className="ws-confirm-scrim"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
      <div
        ref={panelRef}
        className="ws-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="wsConfirmTitle"
        aria-describedby="wsConfirmDesc"
      >
        <div className={`ws-confirm-glyph ${danger ? 'danger' : ''}`}>
          <SignalIcon name={danger ? 'trash' : 'info'} size={20} />
        </div>
        <h2 id="wsConfirmTitle" className="ws-confirm-title">
          {title}
        </h2>
        <p id="wsConfirmDesc" className="ws-confirm-desc">
          {description}
        </p>
        {error ? (
          <p className="ws-inline-error" role="alert" style={{ marginBottom: 12 }}>
            {error}
          </p>
        ) : null}
        <div className="ws-confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="ws-btn ghost"
            aria-label={cancelAriaLabel}
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`ws-btn ${danger ? 'danger' : 'primary'}`}
            aria-label={confirmAriaLabel}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? <span className="ws-spinner" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface SignalViewerImage {
  id: string;
  name: string;
  dataUrl: string;
}

export function SignalImageViewer({
  images,
  index,
  onChange,
  onClose,
}: {
  images: SignalViewerImage[];
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
}): ReactNode {
  const open = images.length > 0 && index >= 0 && index < images.length;
  useBodyScrollLock(open);
  useSignalKeyHandler(open, (event) => {
    if (event.key === 'Escape') {
      onClose();
      return true;
    }
    if (event.key === 'ArrowLeft') {
      if (index > 0) onChange(index - 1);
      return true;
    }
    if (event.key === 'ArrowRight') {
      if (index < images.length - 1) onChange(index + 1);
      return true;
    }
    return false;
  });

  if (!open) return null;
  const image = images[index];
  if (!image) return null;

  return createPortal(
    <div
      className="ws-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр фото"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="ws-viewer-x"
        aria-label="Закрыть просмотр"
        title="Закрыть просмотр"
        onClick={onClose}
      >
        <SignalIcon name="close" size={20} />
      </button>
      {index > 0 ? (
        <button
          type="button"
          className="ws-viewer-nav prev"
          aria-label="Предыдущее фото"
          title="Предыдущее фото"
          onClick={() => onChange(index - 1)}
        >
          <SignalIcon name="arrowLeft" size={20} />
        </button>
      ) : null}
      <figure className="ws-viewer-fig">
        <img src={image.dataUrl} alt={image.name} draggable={false} />
        <figcaption>{image.name}</figcaption>
      </figure>
      {index < images.length - 1 ? (
        <button
          type="button"
          className="ws-viewer-nav next"
          aria-label="Следующее фото"
          title="Следующее фото"
          onClick={() => onChange(index + 1)}
        >
          <SignalIcon name="arrowRight" size={20} />
        </button>
      ) : null}
      <div className="ws-viewer-count">
        {index + 1} / {images.length}
      </div>
    </div>,
    document.body,
  );
}
