import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchNotes, updateNote } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDate } from '@/lib/format';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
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
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { SignalIcon } from '../workspace/signal-icons';
import { SignalConfirm } from '../workspace/signal-overlays';
import { fmtDayShort, stampLabel } from '../workspace/signal-utils';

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

function stripMarkdown(value: string): string {
  return String(value || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function excerptOf(note: Note): string {
  const plain = stripMarkdown(note.body);
  return plain.length > 150 ? `${plain.slice(0, 148).trimEnd()}…` : plain;
}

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
  const signal = useSignalDesign();
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [sort, setSort] = useState<NoteSort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [view, setView] = useState<NoteView>('list');
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notes = useInfiniteQuery({
    queryKey: signal ? ['notes', 'signal', search] : ['notes', search, filter],
    queryFn: ({ pageParam }) =>
      signal
        ? fetchNotes({ search: search || undefined, limit: 100, offset: pageParam })
        : fetchNotes({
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
    void queryClient.invalidateQueries({ queryKey: ['ws-counts'] });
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
  const signalRows = rows.filter((note) => {
    if (filter === 'files') return note.fileCount > 0 || note.images.length > 0;
    if (filter === 'audio') return note.audioCount > 0 || note.audio.length > 0;
    return true;
  });
  const sortedSignalRows = sortNotes(signalRows, sort, direction);
  const sortedRows = sortNotes(rows, sort, direction);

  function changeSort(next: NoteSort): void {
    if (next === sort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(next);
    setDirection('asc');
  }

  function toggleDirection(): void {
    setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
  }

  if (signal) {
    const filesCount = rows.filter((note) => note.fileCount > 0 || note.images.length > 0).length;
    const audioCount = rows.filter((note) => note.audioCount > 0 || note.audio.length > 0).length;
    const controls = (
      <div className="ws-controls">
        <WorkspaceMenu
          label="Фильтр"
          signalIcon="filter"
          icon={null}
          value={filter}
          options={[
            { value: 'all' as const, label: 'Все', count: rows.length },
            { value: 'files' as const, label: 'С файлами', count: filesCount },
            { value: 'audio' as const, label: 'С аудио', count: audioCount },
          ]}
          onChange={setFilter}
        />
        <WorkspaceMenu
          label="Сортировка"
          signalIcon="sortAsc"
          icon={null}
          value={sort}
          options={noteSorts}
          onChange={changeSort}
        />
        <button
          type="button"
          className="ws-icon-btn ws-dir-btn"
          data-dir={direction}
          aria-label={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
          title={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
          onClick={toggleDirection}
        >
          <SignalIcon name={direction === 'asc' ? 'sortAsc' : 'sortDesc'} size={15} />
        </button>
      </div>
    );

    return (
      <div className="fa-page ws-page ws-page-notes">
        <WorkspaceHeader search={search} onSearch={onSearch} controls={controls} />
        <WorkspaceToolbar
          sectionTabs={sectionTabs}
          action={
            <button
              type="button"
              className="ws-btn primary"
              aria-label="Новая заметка"
              onClick={() => setDrawer({ note: null })}
            >
              <SignalIcon name="plus" size={15} />
              <span>Новая заметка</span>
            </button>
          }
        />

        {error ? (
          <p className="ws-inline-error" role="alert">
            <SignalIcon name="warning" size={14} /> {error}
          </p>
        ) : null}

        {notes.isPending ? (
          <div className="ws-notes-list">
            <div className="ws-empty">
              <span>Загрузка заметок…</span>
            </div>
          </div>
        ) : null}

        {notes.isError ? (
          <div className="fa-empty ws-empty">
            <SignalIcon name="notebook" size={22} />
            <b>Не удалось загрузить заметки</b>
            <span>{toRussianError(notes.error, 'Не удалось загрузить заметки')}</span>
            <button type="button" className="ws-btn" onClick={() => void notes.refetch()}>
              Повторить
            </button>
          </div>
        ) : null}

        {!notes.isPending && !notes.isError ? (
          sortedSignalRows.length ? (
            <div className="ws-notes-list">
              {sortedSignalRows.map((note) => {
                const audioCount = note.audioCount || note.audio.length;
                const fileCount = note.fileCount || note.images.length;
                const dates = `Создана ${fmtDayShort(note.createdAt)} · обновлена ${stampLabel(note.updatedAt)}`;
                return (
                  <article
                    key={note.id}
                    className={`ws-note-card row ${note.pinned ? 'pinned' : ''}`}
                    data-note-id={note.id}
                  >
                    <span className="ws-note-glyph">
                      <SignalIcon name="notebook" size={19} />
                    </span>
                    <button
                      type="button"
                      className="ws-note-open"
                      aria-label={`Открыть заметку ${note.title}`}
                      onClick={() => setDrawer({ note })}
                    >
                      <span className="ws-note-line">
                        <span className="ws-note-title">{note.title}</span>
                        {note.pinned ? (
                          <span className="ws-badge pinned">
                            <SignalIcon name="bookmarkFilled" size={11} /> Закреплена
                          </span>
                        ) : null}
                      </span>
                      <span className="ws-note-excerpt">{excerptOf(note)}</span>
                      <span className="ws-note-meta">
                        <span className="ws-note-dates">{dates}</span>
                        <span className="ws-note-atts">
                          {audioCount > 0 ? (
                            <span className="ws-att-chip audio">
                              <SignalIcon name="music" size={11} /> {audioCount}
                            </span>
                          ) : null}
                          {fileCount > 0 ? (
                            <span className="ws-att-chip file">
                              <SignalIcon name="file" size={11} /> {fileCount}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </button>
                    <span className="ws-note-actions">
                      <button
                        type="button"
                        className={`ws-icon-btn ${note.pinned ? 'on' : ''}`}
                        aria-label={note.pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                        title={note.pinned ? 'Открепить' : 'Закрепить'}
                        aria-pressed={note.pinned}
                        onClick={() => pinMutation.mutate(note)}
                      >
                        <SignalIcon name={note.pinned ? 'bookmarkFilled' : 'bookmark'} size={15} />
                      </button>
                      <button
                        type="button"
                        className="ws-icon-btn danger"
                        aria-label="Удалить заметку"
                        title="Удалить"
                        onClick={() => setDeleteTarget(note)}
                      >
                        <SignalIcon name="trash" size={15} />
                      </button>
                    </span>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="fa-empty ws-empty">
              <SignalIcon name="notebook" size={22} />
              <b>{rows.length === 0 ? 'Заметок пока нет' : 'Заметок не найдено'}</b>
              <span>
                {rows.length === 0
                  ? 'Создайте первую заметку — холст откроется на весь экран.'
                  : 'Измените фильтр или поисковый запрос.'}
              </span>
            </div>
          )
        ) : null}

        {notes.hasNextPage ? (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              className="ws-btn"
              onClick={() => void notes.fetchNextPage()}
              disabled={notes.isFetchingNextPage}
            >
              {notes.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
            </button>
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

        <SignalConfirm
          open={Boolean(deleteTarget)}
          title="Удалить заметку?"
          description="Заметка переместится в архив, откуда её можно вернуть."
          confirmLabel="Удалить"
          cancelLabel="Отмена"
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

  const filterTabs = (
    <FilterTabs
      value={filter}
      onChange={setFilter}
      ariaLabel="Фильтр заметок"
      options={noteFilters.map((item) => ({
        ...item,
        icon: noteFilterIcons[item.value],
      }))}
    />
  );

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

      {filterTabs}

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
