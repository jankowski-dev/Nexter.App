import { clearNotifications, fetchNotifications, markAllNotificationsRead } from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { NotificationsPanelContent } from './notifications-panel';

interface NotificationsPanelContextValue {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: boolean;
}

const NotificationsPanelContext = createContext<NotificationsPanelContextValue | null>(null);

export function useNotificationsPanel(): NotificationsPanelContextValue {
  const context = useContext(NotificationsPanelContext);
  return (
    context ?? {
      open: () => undefined,
      close: () => undefined,
      toggle: () => undefined,
      isOpen: false,
    }
  );
}

export function NotificationsPanelProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const markedRef = useRef(false);
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => fetchNotifications(8),
    enabled: isOpen,
    refetchInterval: isOpen ? 15_000 : false,
  });

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
  }, [queryClient]);

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: invalidate,
  });
  const clear = useMutation({
    mutationFn: clearNotifications,
    onSuccess: invalidate,
  });

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((value) => !value), []);

  useEffect(() => {
    if (!isOpen) {
      markedRef.current = false;
      return;
    }

    const unread = notifications.data?.unreadCount ?? 0;
    if (unread > 0 && !markedRef.current && !markAll.isPending) {
      markedRef.current = true;
      markAll.mutate();
    }
  }, [isOpen, markAll, notifications.data?.unreadCount]);

  useEffect(() => {
    if (!isOpen) return;

    function onMouseDown(event: MouseEvent): void {
      const target = event.target as HTMLElement;
      if (target.closest('[data-notification-bell]')) return;
      if (panelRef.current && !panelRef.current.contains(target)) {
        setIsOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setIsOpen(false);
    }

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  async function clearAll(): Promise<void> {
    if (
      await confirm({
        title: 'Очистить уведомления?',
        description: 'Все уведомления будут скрыты из списка.',
        confirmLabel: 'Очистить',
        variant: 'danger',
      })
    ) {
      clear.mutate();
    }
  }

  return (
    <NotificationsPanelContext.Provider value={{ open, close, toggle, isOpen }}>
      {children}
      {isOpen ? (
        <div
          ref={panelRef}
          className="notifications-panel fixed inset-x-2 top-16 z-50 w-auto rounded-xl border border-zinc-200 bg-white shadow-2xl md:inset-x-auto md:right-6 md:w-[380px]"
        >
          <NotificationsPanelContent
            notifications={notifications.data?.data ?? []}
            isPending={notifications.isPending}
            isError={notifications.isError}
            onRetry={() => void notifications.refetch()}
            onClear={() => void clearAll()}
            onMarkAll={() => markAll.mutate()}
            onNavigate={close}
          />
        </div>
      ) : null}
    </NotificationsPanelContext.Provider>
  );
}
