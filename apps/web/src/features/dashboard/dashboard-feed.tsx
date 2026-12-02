import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate, formatRelativeTime, pluralizeRu } from '@/lib/format';
import type { Note, Notification } from '@nexter/contracts';
import { Link } from '@tanstack/react-router';
import { noteExcerpt } from './dashboard-utils';

interface NotificationsCardProps {
  notifications: Notification[];
  unreadCount: number;
  loading?: boolean;
  error?: string;
  onRetry: () => void;
}

interface NotesCardProps {
  notes: Note[];
  loading?: boolean;
  error?: string;
  onRetry: () => void;
}

function ErrorRow({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
      <span className="text-sm text-red-700">{error}</span>
      {onRetry ? (
        <Button variant="secondary" className="h-7 shrink-0 px-2 text-xs" onClick={onRetry}>
          Повторить
        </Button>
      ) : null}
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-2" aria-label="Загрузка">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="h-10 animate-pulse rounded-lg bg-zinc-100" />
      ))}
    </div>
  );
}

const feedRowClass = 'block rounded-xl border border-zinc-200 bg-zinc-50/70 p-3';

export function NotificationsCard({
  notifications,
  unreadCount,
  loading,
  error,
  onRetry,
}: NotificationsCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle>Уведомления</CardTitle>
          {unreadCount > 0 ? (
            <Badge tone="info">
              {unreadCount} {pluralizeRu(unreadCount, 'новое', 'новых', 'новых')}
            </Badge>
          ) : null}
        </div>
        <Button variant="ghost" className="h-8 px-3 text-xs" asChild>
          <Link to="/notifications">Все уведомления</Link>
        </Button>
      </CardHeader>

      {loading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorRow error={error} onRetry={onRetry} />
      ) : notifications.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
          Уведомлений нет
        </p>
      ) : (
        <div className="space-y-2">
          {notifications.slice(0, 5).map((notification) => {
            const [bodyHead] = notification.body.split(' · ');
            const content = (
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-zinc-900">
                    {notification.title}
                  </span>
                  {notification.readAt === null ? <Badge tone="success">новое</Badge> : null}
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  {bodyHead ? (
                    <span className="truncate text-xs text-zinc-500">{bodyHead}</span>
                  ) : null}
                  <span className="shrink-0 text-xs text-zinc-400">
                    {formatRelativeTime(notification.createdAt)}
                  </span>
                </div>
              </div>
            );

            return notification.href ? (
              <a key={notification.id} href={notification.href} className={feedRowClass}>
                {content}
              </a>
            ) : (
              <div key={notification.id} className={feedRowClass}>
                {content}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function NotesCard({ notes, loading, error, onRetry }: NotesCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Заметки</CardTitle>
        <Button variant="ghost" className="h-8 px-3 text-xs" asChild>
          <Link to="/notes">Все заметки</Link>
        </Button>
      </CardHeader>

      {loading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorRow error={error} onRetry={onRetry} />
      ) : notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
          Заметок нет
        </p>
      ) : (
        <div className="space-y-2">
          {notes.slice(0, 5).map((note) => (
            <Link key={note.id} to="/notes" className={feedRowClass}>
              <span className="block truncate text-sm font-medium text-zinc-900">{note.title}</span>
              <span className="mt-0.5 block truncate text-xs text-zinc-500">
                {noteExcerpt(note.body)}
              </span>
              <span className="mt-0.5 block text-xs text-zinc-400">
                {formatDate(note.updatedAt)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
