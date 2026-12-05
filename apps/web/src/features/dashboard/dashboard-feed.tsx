import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatDateTime, pluralizeRu } from '@/lib/format';
import { BookmarkIcon, NotebookIcon } from '@/components/ui/icons';
import type { Note, Notification } from '@nexter/contracts';
import { Link } from '@tanstack/react-router';
import { NotificationRow } from '../notifications/notification-row';
import { DashboardSectionTitle } from './dashboard-section-title';

interface NotificationsCardProps {
  notifications: Notification[];
  unreadCount?: number;
  loading?: boolean;
  error?: string;
  onClear: () => void;
  onOpenAll?: () => void;
  clearing?: boolean;
  onRetry: () => void;
}

interface NotesCardProps {
  notes: Note[];
  loading?: boolean;
  error?: string;
  onOpen: (note: Note) => void;
  onTogglePin: (note: Note) => void;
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

export function NotificationsCard({
  notifications,
  unreadCount = 0,
  loading,
  error,
  onClear,
  onOpenAll,
  clearing = false,
  onRetry,
}: NotificationsCardProps) {
  return (
    <Card className="flex h-full flex-col">
      <DashboardSectionTitle
        icon="notifications"
        title="Уведомления"
        actions={
          <>
            {unreadCount > 0 ? (
              <Badge tone="info" className="hidden shrink-0 min-[1700px]:inline-flex">
                {unreadCount} {pluralizeRu(unreadCount, 'новое', 'новых', 'новых')}
              </Badge>
            ) : null}
            <Button
              variant="ghost"
              className="hidden h-8 px-2 text-xs text-red-700 hover:bg-red-50 hover:text-red-800 min-[1700px]:inline-flex"
              onClick={onClear}
              disabled={clearing || notifications.length === 0}
            >
              {clearing ? 'Очищаю…' : 'Очистить'}
            </Button>
            <Button variant="ghost" className="h-8 px-3 text-xs" onClick={onOpenAll}>
              Все уведомления
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorRow error={error} onRetry={onRetry} />
      ) : notifications.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
          Уведомлений нет
        </p>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-5 gap-1">
          {notifications.slice(0, 5).map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
              compact
              showLink={false}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

export function NotesCard({ notes, loading, error, onOpen, onTogglePin, onRetry }: NotesCardProps) {
  return (
    <Card className="flex h-full flex-col">
      <DashboardSectionTitle
        icon="notes"
        title="Заметки"
        actions={
          <Button variant="ghost" className="h-8 px-3 text-xs" asChild>
            <Link to="/workspace/notes">Все заметки</Link>
          </Button>
        }
      />

      {loading ? (
        <LoadingRows />
      ) : error ? (
        <ErrorRow error={error} onRetry={onRetry} />
      ) : notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
          Заметок нет
        </p>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-5 gap-1">
          {notes.slice(0, 5).map((note) => (
            <div
              key={note.id}
              data-note-row={note.id}
              className="flex h-full items-center gap-2 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/70 px-2.5 py-1.5 transition-colors hover:border-emerald-300"
            >
              <button
                type="button"
                onClick={() => onOpen(note)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  data-note-icon={note.id}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"
                >
                  <NotebookIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-zinc-900">
                    {note.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] leading-4 text-zinc-500">
                    Последнее редактирование · {formatDateTime(note.updatedAt)}
                  </span>
                </span>
              </button>
              <Button
                variant="ghost"
                data-note-pin={note.id}
                className={`h-7 w-7 shrink-0 p-0 ${
                  note.pinned ? 'text-emerald-700' : 'text-zinc-400 hover:text-zinc-700'
                }`}
                aria-label={note.pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                title={note.pinned ? 'Открепить' : 'Закрепить'}
                onClick={() => onTogglePin(note)}
              >
                <BookmarkIcon filled={note.pinned} className="h-[16px] w-[16px]" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
