import { NavIcon } from '@/components/nav-icon';
import { useNotificationsPanel } from './notifications-panel-context';

export function NotificationBell({ unreadCount }: { unreadCount: number }) {
  const { toggle, isOpen } = useNotificationsPanel();

  return (
    <button
      type="button"
      aria-label="Уведомления"
      aria-expanded={isOpen}
      title="Уведомления"
      data-notification-bell
      onClick={toggle}
      className={`relative flex h-7 w-7 items-center justify-center rounded-lg transition ${
        isOpen ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
      }`}
    >
      <NavIcon name="notifications" className="h-4 w-4" />
      {unreadCount > 0 ? (
        <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-white px-1 text-center text-[9px] font-semibold leading-4 text-[#5b21b6] shadow-sm ring-1 ring-[#c4b5fd]">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      ) : null}
    </button>
  );
}
