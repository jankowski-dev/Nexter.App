import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { FilesLineIcon, type FilesLineIconName } from './files-icons';

export interface FilesV2MenuItem {
  kind: 'item';
  id: string;
  label: string;
  icon?: FilesLineIconName;
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface FilesV2MenuSeparator {
  kind: 'separator';
  id: string;
}

export interface FilesV2MenuHeading {
  kind: 'heading';
  id: string;
  label: string;
}

export type FilesV2MenuEntry = FilesV2MenuItem | FilesV2MenuSeparator | FilesV2MenuHeading;

export type FilesV2MenuKind = 'file' | 'folder' | 'background' | 'sort';

export interface ResolveMenuPositionInput {
  x: number;
  y: number;
  menu: { width: number; height: number };
  viewport: { width: number; height: number };
  pad?: number;
}

/** Clamps a fixed context menu inside the viewport with a small edge padding. */
export function resolveMenuPosition({ x, y, menu, viewport, pad = 10 }: ResolveMenuPositionInput): {
  left: number;
  top: number;
} {
  const left = Math.max(pad, Math.min(x, viewport.width - menu.width - pad));
  const top = Math.max(pad, Math.min(y, viewport.height - menu.height - pad));
  return { left, top };
}

export interface FilesV2MenuListProps {
  items: readonly FilesV2MenuEntry[];
  kind: FilesV2MenuKind | 'menu';
  testId?: string;
  label?: string;
  width?: number;
  style?: CSSProperties;
  className?: string;
  listRef?: RefObject<HTMLDivElement | null>;
  onItemSelect?: (item: FilesV2MenuItem) => void;
}

export function FilesV2MenuList({
  items,
  kind,
  testId = 'context-menu',
  label,
  width,
  style,
  className,
  listRef,
  onItemSelect,
}: FilesV2MenuListProps) {
  return (
    <div
      ref={listRef}
      className={`fl-menu${className ? ` ${className}` : ''}`}
      role="menu"
      data-testid={testId}
      data-context-kind={kind}
      aria-label={label}
      style={{ ...(width ? { width } : {}), ...style }}
    >
      {items.map((entry) => {
        if (entry.kind === 'separator') {
          return <div key={entry.id} className="fl-menu-sep" role="separator" />;
        }
        if (entry.kind === 'heading') {
          return (
            <div key={entry.id} className="fl-menu-label">
              {entry.label}
            </div>
          );
        }
        return (
          <button
            key={entry.id}
            type="button"
            className={`fl-menu-item${entry.danger ? ' danger' : ''}`}
            role="menuitem"
            data-opt={entry.id}
            disabled={entry.disabled}
            tabIndex={-1}
            onClick={() => {
              if (entry.disabled) return;
              onItemSelect?.(entry);
            }}
          >
            <span className="mi">
              <FilesLineIcon name={entry.icon ?? 'file'} size={16} />
            </span>
            <span>{entry.label}</span>
            {entry.checked ? (
              <span className="mk">
                <FilesLineIcon name="check" size={14} />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export interface FilesV2ContextMenuProps {
  items: readonly FilesV2MenuEntry[];
  x: number;
  y: number;
  kind: FilesV2MenuKind;
  label?: string;
  testId?: string;
  width?: number;
  onClose: () => void;
}

export function FilesV2ContextMenu({
  items,
  x,
  y,
  kind,
  label,
  testId = 'context-menu',
  width,
  onClose,
}: FilesV2ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [position, setPosition] = useState<{ left: number; top: number; origin: string } | null>(
    null,
  );

  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    // offsetWidth/offsetHeight are layout sizes and ignore the opening scale
    // transform, so the viewport clamp stays exact while animating.
    const menuWidth = element.offsetWidth;
    const menuHeight = element.offsetHeight;
    const { left, top } = resolveMenuPosition({
      x,
      y,
      menu: { width: menuWidth, height: menuHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    const originX = Math.max(8, Math.min(menuWidth - 8, x - left));
    const originY = Math.max(8, Math.min(menuHeight - 8, y - top));
    setPosition({ left, top, origin: `${originX}px ${originY}px` });
  }, [items.length, x, y, width]);

  useEffect(() => {
    previousFocusRef.current =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const element = menuRef.current;
    const first = element?.querySelector<HTMLButtonElement>('.fl-menu-item:not(:disabled)');
    first?.focus({ preventScroll: true });

    const onPointerDown = (event: PointerEvent): void => {
      if (element && !element.contains(event.target as Node)) onCloseRef.current();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key === 'Tab') {
        onCloseRef.current();
        return;
      }
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Home' ||
        event.key === 'End'
      ) {
        const list = Array.from(
          element?.querySelectorAll<HTMLButtonElement>('.fl-menu-item:not(:disabled)') ?? [],
        );
        if (list.length === 0) return;
        event.preventDefault();
        const current = list.indexOf(document.activeElement as HTMLButtonElement);
        let next = 0;
        if (event.key === 'ArrowDown') next = (current + 1 + list.length) % list.length;
        else if (event.key === 'ArrowUp') next = (current - 1 + list.length) % list.length;
        else if (event.key === 'End') next = list.length - 1;
        list[next]?.focus({ preventScroll: true });
      }
    };
    const onResize = (): void => onCloseRef.current();

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
      const previous = previousFocusRef.current;
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  if (typeof document === 'undefined') return null;

  const style: CSSProperties & Record<'--menu-origin', string> = {
    left: position?.left ?? 0,
    top: position?.top ?? 0,
    visibility: position ? 'visible' : 'hidden',
    '--menu-origin': position?.origin ?? 'top left',
  };

  return createPortal(
    <FilesV2MenuList
      items={items}
      kind={kind}
      testId={testId}
      label={label}
      width={width}
      style={style}
      listRef={menuRef}
      onItemSelect={(item) => {
        onCloseRef.current();
        item.onSelect();
      }}
    />,
    document.body,
  );
}
