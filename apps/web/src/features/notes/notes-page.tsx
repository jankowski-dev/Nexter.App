import { fetchNotes, updateNote } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Note } from '@nexter/contracts';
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
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [sort, setSort] = useState<NoteSort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notes = useInfiniteQuery({
    queryKey: ['notes', 'signal', search],
    queryFn: ({ pageParam }) =>
      fetchNotes({ search: search || undefined, limit: 100, offset: pageParam }),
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
