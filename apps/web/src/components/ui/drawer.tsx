import { cn } from '@/lib/utils';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useStudioDesign } from '@/lib/design';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function Drawer({
  open,
  onClose,
  title,
  titleIcon,
  titleAccessory,
  description,
  children,
  footer,
  wide = false,
  size,
  placement = 'right',
  inert = false,
  closeDisabled = false,
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  titleIcon?: ReactNode;
  titleAccessory?: ReactNode;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  size?: 'md' | 'lg' | 'xl' | 'third';
  placement?: 'right' | 'beside';
  inert?: boolean;
  closeDisabled?: boolean;
  bodyClassName?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const studio = useStudioDesign();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);

  useBodyScrollLock(mounted);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }

    if (!mounted) return;
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), 240);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
  }, [onClose, closeDisabled]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !closeDisabledRef.current) onCloseRef.current();
    }

    document.addEventListener('keydown', onKeyDown);
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [open]);

  if (!mounted) return null;

  const resolvedSize = wide ? 'lg' : (size ?? 'lg');

  return createPortal(
    <div
      className={`fixed inset-0 flex p-3 sm:p-4 ${placement === 'beside' ? 'z-[60] bg-transparent' : 'z-50 bg-zinc-900/30'} ${
        visible ? 'dialog-overlay-enter' : 'dialog-overlay-exit pointer-events-none'
      }`}
      role="presentation"
      aria-hidden={inert || !visible || undefined}
      inert={inert || !visible || undefined}
      onMouseDown={(event) => {
        if (visible && event.target === event.currentTarget && !closeDisabled) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          'ml-auto flex h-full max-h-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none',
          studio && 'studio-panel',
          visible ? 'drawer-panel-enter' : 'drawer-panel-exit',
          resolvedSize === 'md' && 'w-full max-w-xl',
          resolvedSize === 'lg' && 'w-full max-w-3xl',
          resolvedSize === 'xl' && 'w-full max-w-5xl',
          resolvedSize === 'third' && 'w-full sm:w-1/3 sm:min-w-[420px] sm:max-w-[720px]',
          placement === 'beside' && 'lg:mr-[768px] lg:w-[calc(100vw-768px)]',
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-zinc-900">
              {titleIcon}
              {title}
              {titleAccessory ? (
                <span className="ml-1 inline-flex shrink-0">{titleAccessory}</span>
              ) : null}
            </h2>
            {description ? <p className="mt-1 text-sm text-zinc-500">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            className="rounded-md px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Закрыть"
          >
            ✕
          </button>
        </div>
        <div
          data-drawer-body
          className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain p-6', bodyClassName)}
        >
          {children}
        </div>
        {footer ? (
          <div className="flex justify-end gap-2 border-t border-zinc-200 px-6 py-3">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
