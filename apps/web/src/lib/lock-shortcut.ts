export interface LockShortcutEvent {
  key: string;
  code?: string;
  shiftKey: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: {
    tagName?: string;
    isContentEditable?: boolean;
  } | null;
}

/**
 * Shift+L locks the app. It must not fire while the owner is typing in a form
 * control or contenteditable area, where Shift+L is a normal capital letter.
 * The physical `code` check keeps the shortcut working on non-Latin layouts
 * (for example a Russian layout where Shift+L produces "Д").
 */
export function isLockShortcut(event: LockShortcutEvent): boolean {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.code !== 'KeyL' && event.key.toLowerCase() !== 'l') return false;
  const tag = event.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return false;
  return !event.target?.isContentEditable;
}
