import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchNotes, updateNote } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDate } from '@/lib/format';
import { useStudioDesign } from '@/lib/design';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Note } from '@nexter/contracts';
import {
  AudioIcon,
  BookmarkIcon,
  FolderIcon,
  NotebookIcon,
  PaperclipIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { NoteDrawer } from './note-drawer';
import { sortNotes } from './notes-sort';
import { WorkspaceToolbar } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';

interface DrawerState {
  note: Note | null;
}

type NoteFilter = 'all' | 'files' | 'audio';
type NoteSort = 'updated' | 'created';
type NoteView = 'list' | 'grid';

const noteFilters: ReadonlyArray<{ value: NoteFilter; label: string }> = [
  { value: 'all', label: 'Все заметки' },
  { value: 'audio', label: 'С аудио' },
  { value: 'files', label: 'С файлами' },
];

const noteFilterIcons = {
  all: <FolderIcon className="h-4 w-4" />,
  audio: <AudioIcon className="h-4 w-4" />,
  files: <PaperclipIcon className="h-4 w-4" />,
} as const;

const noteSorts: ReadonlyArray<{ value: NoteSort; label: string }> = [
  { value: 'updated', label: 'По изменению' },
  { value: 'created', label: 'По созданию' },
];

export function NotesPage({
  search,
  onSearch,
  sectionTabs,
}: {
  search: string;
  onSearch: (value: string) => void;
  sectionTabs: ReactNode;
}) {
  const queryClient = useQueryClient();
  const studio = useStudioDesign();
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [sort, setSort] = useState<NoteSort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [view, setView] = useState<NoteView>('list');
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notes = useInfiniteQuery({
    queryKey: ['notes', search, filter],
    queryFn: ({ pageParam }) =>
      fetchNotes({
        search: search || undefined,
        hasFiles: filter === 'files' ? true : undefined,
        hasAudio: filter === 'audio' ? true : undefined,
        limit: 30,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, lastPageParam) =>
      last.hasMore ? lastPageParam + last.data.length : undefined,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notes'] });
  };

  const pinMutation = useMutation({
    mutationFn: (note: Note) => updateNote(note.id, { pinned: !note.pinned }),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось изменить заметку')),
  });

  const deleteMutation = useMutation({
    mutationFn: (note: Note) => updateNote(note.id, { archived: true }),
    onSuccess: () => {
      setError(null);
      setDeleteTarget(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить заметку')),
  });

  const rows = notes.data?.pages.flatMap((page) => page.data) ?? [];
  const sortedRows = sortNotes(rows, sort, direction);

  function changeSort(next: NoteSort): void {
    if (next === sort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(next);
    setDirection('asc');
  }

  return (
    <div className="space-y-4">
      <WorkspaceHeader
        search={search}
        onSearch={onSearch}
        sorts={noteSorts}
        sort={sort}
        onSort={changeSort}
        view={view}
        onView={setView}
      />
      <WorkspaceToolbar
        sectionTabs={sectionTabs}
        view={view}
        onView={setView}
        action={<Button onClick={() => setDrawer({ note: null })}>Новая заметка</Button>}
      />

      <FilterTabs
        value={filter}
        onChange={setFilter}
        ariaLabel="Фильтр заметок"
        options={noteFilters.map((item) => ({
          ...item,
          icon: noteFilterIcons[item.value],
        }))}
      />

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {notes.isPending ? <LoadingRows rows={6} /> : null}
      {notes.isError ? (
        <ErrorState
          message={toRussianError(notes.error, 'Не удалось загрузить заметки')}
          onRetry={() => void notes.refetch()}
        />
      ) : null}

      {!notes.isPending && !notes.isError ? (
        <div
          className={
            view === 'grid'
              ? 'notes-collection grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
              : 'notes-collection space-y-2'
          }
        >
          {sortedRows.map((note) => (
            <Card
              key={note.id}
              className={`cursor-pointer p-4 transition-colors ${
                studio ? 'hover:border-[#d8d2ff]' : 'hover:border-emerald-300'
              } ${
                view === 'grid'
                  ? 'flex h-full flex-col items-stretch gap-3'
                  : 'flex flex-wrap items-center justify-between gap-3'
              }`}
              onClick={() => setDrawer({ note })}
            >
              <div
                className={`flex min-w-0 gap-3 ${view === 'grid' ? 'items-start' : 'items-center'}`}
              >
                <span
                  className={`ui2-note-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    studio ? 'bg-[#f1edff] text-[#6d4aff]' : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <NotebookIcon />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ui2-note-title truncate text-base font-semibold text-zinc-900">
                      {note.title}
                    </span>
                    {note.pinned ? <Badge tone="info">Закреплена</Badge> : null}
                    {note.attachmentCount > 0 ? (
                      <span
                        className="ui2-count-chip inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600"
                        title={`Вложений: ${note.attachmentCount}`}
                      >
                        <PaperclipIcon className="h-4 w-4" />
                        {note.attachmentCount}
                      </span>
                    ) : null}
                  </div>
                  <div className="ui2-note-meta mt-1 text-xs text-zinc-500">
                    Создана {formatDate(note.createdAt)} · обновлена {formatDate(note.updatedAt)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className={`h-8 w-8 p-0 ${
                    note.pinned
                      ? studio
                        ? 'text-[#6d4aff]'
                        : 'text-emerald-700'
                      : 'text-zinc-400 hover:text-zinc-700'
                  }`}
                  aria-label={note.pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                  title={note.pinned ? 'Открепить' : 'Закрепить'}
                  onClick={(event) => {
                    event.stopPropagation();
                    pinMutation.mutate(note);
                  }}
                >
                  <BookmarkIcon filled={note.pinned} className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  className="h-8 w-8 p-0 text-zinc-500 hover:text-red-700"
                  aria-label="Удалить заметку"
                  title="Удалить"
                  onClick={(event) => {
                    event.stopPropagation();
                    setDeleteTarget(note);
                  }}
                >
                  <TrashIcon />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {notes.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            onClick={() => void notes.fetchNextPage()}
            disabled={notes.isFetchingNextPage}
          >
            {notes.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
          </Button>
        </div>
      ) : null}

      {drawer ? (
        <NoteDrawer
          note={drawer.note}
          onClose={() => setDrawer(null)}
          onSaved={() => invalidate()}
          onImagesChanged={invalidate}
          onDeleted={() => {
            invalidate();
            setDrawer(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Удалить заметку?"
        description="Заметка переместится в архив, откуда её можно вернуть."
        confirmAriaLabel="Подтвердить удаление"
        cancelAriaLabel="Отменить удаление"
        busy={deleteMutation.isPending}
        error={error}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
