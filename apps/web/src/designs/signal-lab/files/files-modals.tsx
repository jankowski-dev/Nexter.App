import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { FileFolder } from '@nexter/contracts';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { FilesLineIcon, type FilesLineIconName } from './files-icons';
import { buildFolderTree, flattenFolderTree } from './files-model';

function renderOverlay(content: ReactNode): ReactNode {
  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}

function useModalOverlay(onClose: () => void, focusTarget: 'input' | 'confirm'): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useBodyScrollLock(true);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const selector = focusTarget === 'input' ? '[data-autofocus="input"]' : '[data-autofocus]';
    const timer = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(selector);
      target?.focus({ preventScroll: true });
      if (target instanceof HTMLInputElement) target.select();
    }, 20);
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown, true);
      const previous = previousFocusRef.current;
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [focusTarget]);
}

function scrimMouseDown(event: MouseEvent<HTMLDivElement>, onClose: () => void): void {
  if (event.target === event.currentTarget) onClose();
}

export interface FilesV2PromptModalProps {
  title: string;
  description?: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  confirmText?: string;
  icon?: FilesLineIconName;
  danger?: boolean;
  maxLength?: number;
  validate: (value: string) => string | null;
  onSubmit: (value: string) => Promise<string | null | void> | string | null | void;
  onClose: () => void;
}

export function FilesV2PromptModal({
  title,
  description,
  label,
  initialValue = '',
  placeholder,
  confirmText = 'Сохранить',
  icon = 'folderPlus',
  danger = false,
  maxLength = 120,
  validate,
  onSubmit,
  onClose,
}: FilesV2PromptModalProps) {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  useModalOverlay(onClose, 'input');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (pending) return;
    const message = validate(value);
    if (message) {
      setError(message);
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    try {
      const result = await onSubmit(value);
      if (typeof result === 'string' && result) {
        setError(result);
        inputRef.current?.focus();
        setPending(false);
        return;
      }
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить изменения');
      setPending(false);
    }
  };

  return renderOverlay(
    <div
      className="fl-scrim"
      data-testid="modal"
      onMouseDown={(event) => scrimMouseDown(event, onClose)}
    >
      <form
        className="fl-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <div className="fl-modal-head">
          <span className={`fl-modal-ico${danger ? ' danger' : ''}`}>
            <FilesLineIcon name={icon} size={19} />
          </span>
          <div className="fl-modal-title">
            <h3 id={titleId}>{title}</h3>
            {description ? <p>{description}</p> : null}
          </div>
          <button
            type="button"
            className="fl-iconbtn fl-modal-x"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <FilesLineIcon name="x" size={18} />
          </button>
        </div>
        <div className="fl-modal-body">
          <label className="fl-field">
            <span>{label}</span>
            <input
              ref={inputRef}
              className="fl-input"
              name="value"
              data-testid="modal-input"
              data-autofocus="input"
              autoComplete="off"
              spellCheck={false}
              placeholder={placeholder}
              value={value}
              maxLength={maxLength}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError('');
              }}
            />
          </label>
          <div className="fl-field-error" data-testid="modal-error" role="alert">
            {error}
          </div>
        </div>
        <div className="fl-modal-foot">
          <button type="button" className="fl-btn" data-testid="modal-cancel" onClick={onClose}>
            Отмена
          </button>
          <button
            type="submit"
            className={`fl-btn ${danger ? 'danger' : 'primary'}`}
            data-testid="modal-confirm"
            disabled={pending}
          >
            {pending ? 'Сохранение…' : confirmText}
          </button>
        </div>
      </form>
    </div>,
  );
}

export interface FilesV2ConfirmModalProps {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  icon?: FilesLineIconName;
  danger?: boolean;
  onConfirm: () => Promise<string | null | void> | string | null | void;
  onClose: () => void;
}

export function FilesV2ConfirmModal({
  title,
  description,
  confirmText = 'Удалить',
  cancelText = 'Отмена',
  icon,
  danger = true,
  onConfirm,
  onClose,
}: FilesV2ConfirmModalProps) {
  const titleId = useId();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  useModalOverlay(onClose, 'confirm');

  const handleConfirm = async (): Promise<void> => {
    if (pending) return;
    setPending(true);
    try {
      const result = await onConfirm();
      if (typeof result === 'string' && result) {
        setError(result);
        setPending(false);
        return;
      }
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось выполнить действие');
      setPending(false);
    }
  };

  const iconName: FilesLineIconName = icon ?? (danger ? 'trash' : 'info');

  return renderOverlay(
    <div
      className="fl-scrim"
      data-testid="modal"
      onMouseDown={(event) => scrimMouseDown(event, onClose)}
    >
      <div className="fl-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="fl-modal-head">
          <span className={`fl-modal-ico${danger ? ' danger' : ''}`}>
            <FilesLineIcon name={iconName} size={19} />
          </span>
          <div className="fl-modal-title">
            <h3 id={titleId}>{title}</h3>
            {description ? <p>{description}</p> : null}
          </div>
          <button
            type="button"
            className="fl-iconbtn fl-modal-x"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <FilesLineIcon name="x" size={18} />
          </button>
        </div>
        <div className="fl-modal-body">
          <div className="fl-field-error" data-testid="modal-error" role="alert">
            {error}
          </div>
        </div>
        <div className="fl-modal-foot">
          <button type="button" className="fl-btn" data-testid="modal-cancel" onClick={onClose}>
            {cancelText}
          </button>
          <button
            type="button"
            className={`fl-btn ${danger ? 'danger' : 'primary'}`}
            data-testid="modal-confirm"
            data-autofocus
            disabled={pending}
            onClick={() => void handleConfirm()}
          >
            {pending ? 'Подождите…' : confirmText}
          </button>
        </div>
      </div>
    </div>,
  );
}

export interface MoveRow {
  id: string | null;
  name: string;
  depth: number;
  disabled: boolean;
}

/** Flattens the destination tree; excluded subtrees are not offered. */
export function buildMoveRows(
  folders: readonly FileFolder[],
  excludeIds: readonly string[] = [],
  currentParent?: string | null,
): MoveRow[] {
  const excluded = new Set(excludeIds);
  const available = folders.filter((folder) => !excluded.has(folder.id));
  const rows: MoveRow[] = [
    {
      id: null,
      name: 'Корень хранилища',
      depth: 0,
      disabled: currentParent === null,
    },
  ];
  for (const node of flattenFolderTree(buildFolderTree(available))) {
    rows.push({
      id: node.folder.id,
      name: node.folder.name,
      depth: node.depth,
      disabled: currentParent === node.folder.id,
    });
  }
  return rows;
}

export interface FilesV2MoveDialogProps {
  title?: string;
  description?: string;
  folders: readonly FileFolder[];
  excludeIds?: readonly string[];
  currentParent?: string | null;
  onPick: (target: string | null) => void;
  onClose: () => void;
}

export function FilesV2MoveDialog({
  title = 'Переместить в…',
  description = 'Выберите папку назначения',
  folders,
  excludeIds = [],
  currentParent,
  onPick,
  onClose,
}: FilesV2MoveDialogProps) {
  const titleId = useId();
  useModalOverlay(onClose, 'input');
  const rows = buildMoveRows(folders, excludeIds, currentParent);
  const root = rows[0]!;
  const folderRows = rows.slice(1);

  return renderOverlay(
    <div
      className="fl-scrim"
      data-testid="modal"
      onMouseDown={(event) => scrimMouseDown(event, onClose)}
    >
      <div className="fl-modal wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="fl-modal-head">
          <span className="fl-modal-ico">
            <FilesLineIcon name="move" size={19} />
          </span>
          <div className="fl-modal-title">
            <h3 id={titleId}>{title}</h3>
            <p>{description}</p>
          </div>
          <button
            type="button"
            className="fl-iconbtn fl-modal-x"
            aria-label="Закрыть"
            onClick={onClose}
          >
            <FilesLineIcon name="x" size={18} />
          </button>
        </div>
        <div className="fl-modal-body">
          <div className="fl-move-list" role="listbox" aria-label="Папки">
            <button
              type="button"
              className={`fl-move-item${root.disabled ? ' is-current' : ''}`}
              role="option"
              aria-selected={false}
              data-move-target="root"
              disabled={root.disabled}
              onClick={() => onPick(null)}
            >
              <FilesLineIcon name="hardDrive" size={17} />
              <span>{root.name}</span>
              <small>{root.disabled ? 'текущая папка' : 'в корень'}</small>
            </button>
            <div className="fl-menu-sep" role="separator" />
            {folderRows.map((row) => (
              <button
                key={row.id ?? 'root'}
                type="button"
                className={`fl-move-item${row.disabled ? ' is-current' : ''}`}
                role="option"
                aria-selected={false}
                data-move-target={row.id ?? 'root'}
                disabled={row.disabled}
                style={{ paddingLeft: `${9 + row.depth * 18}px` }}
                onClick={() => onPick(row.id)}
              >
                <FilesLineIcon name="folder" size={17} />
                <span>{row.name}</span>
                {row.disabled ? <small>текущая папка</small> : null}
              </button>
            ))}
          </div>
        </div>
        <div className="fl-modal-foot">
          <button type="button" className="fl-btn" data-testid="modal-cancel" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
    </div>,
  );
}
