import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let inertRootCount = 0;
let previousRootInert = false;
let previousRootAriaHidden: string | null = null;

/**
 * Centered Signal order ticket shell: portal, scroll lock, focus trap, Esc/backdrop
 * handling. Mirrors the approved Airy Signal modal behavior while keeping the
 * ticket's business logic in TokenTradeDrawer.
 */
export function SignalOrderModalShell({
  children,
  ariaLabel,
  className,
  onRequestClose,
  closeDisabled = false,
  zIndex = 60,
}: {
  children: ReactNode;
  ariaLabel: string;
  className?: string;
  onRequestClose: () => void;
  closeDisabled?: boolean;
  zIndex?: number;
}) {
  useBodyScrollLock(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null,
  );
  const closeRef = useRef(onRequestClose);
  const disabledRef = useRef(closeDisabled);

  useEffect(() => {
    closeRef.current = onRequestClose;
    disabledRef.current = closeDisabled;
  }, [onRequestClose, closeDisabled]);

  useEffect(() => {
    const panel = panelRef.current;
    const root = document.getElementById('root');
    if (root) {
      if (inertRootCount === 0) {
        previousRootInert = root.inert;
        previousRootAriaHidden = root.getAttribute('aria-hidden');
      }
      inertRootCount += 1;
      root.inert = true;
      root.setAttribute('aria-hidden', 'true');
    }

    // Respect an autoFocus descendant (e.g. the TOTP code input); focus the panel
    // only while focus is still outside of it.
    const active = document.activeElement as HTMLElement | null;
    if (panel && (!active || active === document.body || !panel.contains(active))) {
      panel.focus({ preventScroll: true });
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      const currentPanel = panelRef.current;
      if (!currentPanel) return;
      // Stacked overlays (confirm dialog, TOTP step-up, nested order ticket)
      // own keyboard handling while they are on top.
      if (document.querySelector('.ui-confirm-panel, .ws-confirm')) return;
      const panels = Array.from(document.querySelectorAll<HTMLElement>('.signal-order-modal'));
      if (panels[panels.length - 1] !== currentPanel) return;
      if (event.key === 'Escape') {
        if (disabledRef.current) return;
        // Dropdowns/date pickers handle Escape themselves (capture phase); if
        // one is still open, don't close the whole ticket.
        if (
          currentPanel.querySelector(
            '[role="listbox"], [role="dialog"], [aria-expanded="true"][aria-haspopup="listbox"], [aria-expanded="true"][aria-haspopup="dialog"]',
          )
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        currentPanel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const focused = document.activeElement as HTMLElement | null;
      const activeIndex = focused ? focusable.indexOf(focused) : -1;
      if (event.shiftKey) {
        if (activeIndex <= 0) {
          event.preventDefault();
          last.focus();
        }
      } else if (activeIndex === -1 || focused === last) {
        event.preventDefault();
        first.focus();
      }
    }

    // Bubble phase so nested capture-phase Escape handlers (currency listbox,
    // date picker, confirm dialog) run first and can stop propagation.
    document.addEventListener('keydown', onKeyDown, false);
    return () => {
      document.removeEventListener('keydown', onKeyDown, false);
      if (root) {
        inertRootCount = Math.max(0, inertRootCount - 1);
        if (inertRootCount === 0) {
          root.inert = previousRootInert;
          if (previousRootAriaHidden === null) root.removeAttribute('aria-hidden');
          else root.setAttribute('aria-hidden', previousRootAriaHidden);
        }
      }
      const opener = openerRef.current;
      if (opener && opener !== document.body && document.contains(opener)) {
        opener.focus({ preventScroll: true });
      } else {
        // Stacked modal closed: keep focus inside the ticket that remains open.
        document
          .querySelector<HTMLElement>('.signal-order-modal:not(.signal-totp-modal)')
          ?.focus({ preventScroll: true });
      }
    };
  }, []);

  return createPortal(
    <div
      className="overlay"
      data-modal-overlay=""
      style={{ zIndex }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onRequestClose();
      }}
    >
      <div
        ref={panelRef}
        className={className ? `modal signal-order-modal ${className}` : 'modal signal-order-modal'}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        data-modal-type="order"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
