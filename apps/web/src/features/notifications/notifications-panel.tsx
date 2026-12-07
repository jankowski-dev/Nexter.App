import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { NotificationRow } from './notification-row';
import type { Notification } from '@nexter/contracts';

export function NotificationsPanelContent({
  notifications,
  isPending,
  isError,
  onRetry,
  onClear,
  onMarkAll,
  onNavigate,
}: {
  notifications: Notification[];
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  onClear: () => void;
  onMarkAll: () => void;
  onNavigate: () => void;
}) {
  const unread = notifications.filter((notification) => !notification.readAt).length;
  const hasRows = notifications.length > 0;

  return (
    <div className="space-y-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-zinc-900">Уведомления</h2>
          {unread > 0 ? (
            <span className="rounded-full bg-white px-1.5 text-[10px] font-semibold leading-5 text-[#5b21b6] shadow-sm ring-1 ring-[#c4b5fd]">
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            className="h-8 px-2 text-xs"
            onClick={onMarkAll}
            disabled={!hasRows || unread === 0}
          >
            Прочитать все
          </Button>
          <Button
            variant="ghost"
            className="h-8 px-2 text-xs text-red-700"
            onClick={onClear}
            disabled={!hasRows}
          >
            Очистить
          </Button>
        </div>
      </div>

      {isPending ? <LoadingRows rows={3} /> : null}
      {isError ? <ErrorState message="Не удалось загрузить уведомления" onRetry={onRetry} /> : null}
      {!isPending && !isError && !hasRows ? (
        <Card className="p-3">
          <CardTitle>Уведомлений пока нет</CardTitle>
          <CardDescription>
            Здесь появятся события остановки ботов, завершения длительных операций и другие
            системные сообщения.
          </CardDescription>
        </Card>
      ) : null}
      {!isPending && !isError && hasRows ? (
        <div className="max-h-[min(70vh,520px)] space-y-2 overflow-y-auto pr-1">
          {notifications.map((notification) => (
            <div key={notification.id} onClick={onNavigate}>
              <NotificationRow notification={notification} compact />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
