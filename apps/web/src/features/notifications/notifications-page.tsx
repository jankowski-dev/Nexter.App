import { useRuntimeSettings } from '../settings/use-settings';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { clearNotifications, fetchNotifications, markAllNotificationsRead } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { NotificationRow } from './notification-row';
import { useConfirm } from '@/lib/confirm';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { NotificationsResponse } from '@nexter/contracts';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const runtime = useRuntimeSettings();
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => fetchNotifications(100),
    refetchInterval: runtime.notificationsPollSeconds * 1000,
  });
  const clearAll = useMutation({
    mutationFn: clearNotifications,
    onSuccess: () => {
      queryClient.setQueryData<NotificationsResponse>(['notifications'], (current) =>
        current ? { ...current, data: [], unreadCount: 0 } : current,
      );
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
  });
  const markAllRead = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.setQueryData<NotificationsResponse>(['notifications'], (current) => {
        if (!current) return current;
        const readAt = new Date().toISOString();
        return {
          ...current,
          unreadCount: 0,
          data: current.data.map((notification) =>
            notification.readAt ? notification : { ...notification, readAt },
          ),
        };
      });
      void queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
    },
  });

  useEffect(() => {
    if (!notifications.data || notifications.data.unreadCount === 0) return;
    if (markAllRead.isPending || markAllRead.isError) return;
    markAllRead.mutate();
  }, [notifications.data, markAllRead]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Уведомления"
        subtitle="События ботов, длительных операций и фоновых задач."
        actions={
          <>
            <Button variant="secondary" onClick={() => void notifications.refetch()}>
              Обновить
            </Button>
            <Button
              variant="secondary"
              className="text-red-700"
              disabled={clearAll.isPending || (notifications.data?.data.length ?? 0) === 0}
              onClick={async () => {
                if (
                  await confirm({
                    title: 'Очистить уведомления?',
                    description: 'Все уведомления будут скрыты из списка.',
                    confirmLabel: 'Очистить',
                    variant: 'danger',
                  })
                ) {
                  clearAll.mutate();
                }
              }}
            >
              {clearAll.isPending ? 'Очищаю…' : 'Очистить'}
            </Button>
          </>
        }
      />

      {notifications.isPending ? <LoadingRows rows={5} /> : null}
      {notifications.isError ? (
        <ErrorState
          message={toRussianError(notifications.error, 'Не удалось загрузить уведомления')}
          onRetry={() => void notifications.refetch()}
        />
      ) : null}

      {!notifications.isPending && !notifications.isError ? (
        (notifications.data?.data.length ?? 0) === 0 ? (
          <Card>
            <CardTitle>Уведомлений пока нет</CardTitle>
            <CardDescription>
              Здесь появятся события остановки ботов, завершения длительных операций и другие
              системные сообщения.
            </CardDescription>
          </Card>
        ) : (
          <div className="space-y-2">
            {(notifications.data?.data ?? []).map((notification) => (
              <NotificationRow key={notification.id} notification={notification} />
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
