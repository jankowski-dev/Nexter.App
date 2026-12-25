import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { CheckIcon, ClockIcon, FolderIcon } from '@/components/ui/icons';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { createTask, fetchTasks, updateTask } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Task, TaskStatus } from '@nexter/contracts';
import { TaskCalendar } from './task-calendar';
import { TaskDialog } from './task-dialog';
import { TaskCompactRow } from './task-row';
import { WorkspaceToolbar } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';

type TaskFilter = 'all' | 'open' | 'done';
type TaskView = 'list' | 'calendar';
type TaskSort = 'updated' | 'created' | 'due';

const taskFilters: ReadonlyArray<{ value: TaskFilter; label: string }> = [
  { value: 'open', label: 'Открытые' },
  { value: 'done', label: 'Выполненные' },
  { value: 'all', label: 'Все задачи' },
];

const taskFilterIcons = {
  open: <ClockIcon className="h-4 w-4" />,
  done: <CheckIcon className="h-4 w-4" />,
  all: <FolderIcon className="h-4 w-4" />,
} as const;

const taskSorts: ReadonlyArray<{ value: TaskSort; label: string }> = [
  { value: 'updated', label: 'По изменению' },
  { value: 'created', label: 'По созданию' },
  { value: 'due', label: 'По дате' },
];

interface TaskDrawerState {
  task: Task | null;
  initialDue?: string;
}

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthRange(month: Date): { from: string; to: string } {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);

  return { from: start.toISOString(), to: end.toISOString() };
}

export function TasksPage({
  search,
  onSearch,
  sectionTabs,
}: {
  search: string;
  onSearch: (value: string) => void;
  sectionTabs: ReactNode;
}) {
  const queryClient = useQueryClient();
  const signal = useSignalDesign();
  const [view, setView] = useState<TaskView>('calendar');
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [filter, setFilter] = useState<TaskFilter>('open');
  const [sort, setSort] = useState<TaskSort>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [drawer, setDrawer] = useState<TaskDrawerState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = view === 'calendar' ? monthRange(month) : null;
  const tasks = useQuery({
    queryKey: ['tasks', view, search, range?.from ?? null, range?.to ?? null],
    queryFn: () =>
      fetchTasks({
        search: search || undefined,
        ...(range ?? {}),
        limit: view === 'calendar' ? 500 : 200,
      }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['ws-counts'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({ task, status }: { task: Task; status: TaskStatus }) =>
      updateTask(task.id, { status, applyToSeries: false }),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось изменить задачу')),
  });

  const moveMutation = useMutation({
    mutationFn: ({ task, date }: { task: Task; date: string }) => {
      const source = task.dueAt ? new Date(task.dueAt) : null;
      const hours = String(source?.getHours() ?? 12).padStart(2, '0');
      const minutes = String(source?.getMinutes() ?? 0).padStart(2, '0');
      return updateTask(task.id, {
        dueAt: new Date(`${date}T${hours}:${minutes}:00`).toISOString(),
        dueHasTime: task.dueHasTime,
        applyToSeries: false,
      });
    },
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось перенести задачу')),
  });

  const copyMutation = useMutation({
    mutationFn: ({ task, date }: { task: Task; date: string }) => {
      const source = task.dueAt ? new Date(task.dueAt) : null;
      const hours = String(source?.getHours() ?? 12).padStart(2, '0');
      const minutes = String(source?.getMinutes() ?? 0).padStart(2, '0');
      return createTask({
        title: task.title,
        description: task.description,
        tags: task.tags,
        dueAt: new Date(`${date}T${hours}:${minutes}:00`).toISOString(),
        dueHasTime: task.dueHasTime,
        relatedAssetId: task.relatedAssetId,
      });
    },
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось скопировать задачу')),
  });

  const deleteMutation = useMutation({
    mutationFn: (task: Task) => updateTask(task.id, { archived: true }),
    onSuccess: () => {
      setError(null);
      setDeleteTarget(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить задачу')),
  });

  function openCreate(date?: string) {
    setDrawer({ task: null, initialDue: date });
  }

  function openView(task: Task) {
    setDrawer({ task });
  }

  function closeDrawer() {
    setDrawer(null);
  }

  const rows = tasks.data?.data ?? [];
  const visibleRows = rows.filter((task) => filter === 'all' || task.status === filter);
  const sortedRows = [...visibleRows].sort((left, right) => {
    const multiplier = direction === 'asc' ? 1 : -1;
    if (sort === 'due') {
      if (!left.dueAt && !right.dueAt) return 0;
      if (!left.dueAt) return 1;
      if (!right.dueAt) return -1;
      return left.dueAt.localeCompare(right.dueAt) * multiplier;
    }
    const field = sort === 'updated' ? 'updatedAt' : 'createdAt';
    return left[field].localeCompare(right[field]) * multiplier;
  });
  const now = new Date();

  function changeSort(next: TaskSort): void {
    if (next === sort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(next);
    setDirection('asc');
  }

  const filterTabs = (
    <FilterTabs
      value={filter}
      onChange={setFilter}
      ariaLabel="Фильтр задач"
      className={signal ? 'ws-filters' : undefined}
      options={taskFilters.map((item) => ({
        ...item,
        icon: taskFilterIcons[item.value],
        count: rows.filter((task) => (item.value === 'all' ? true : task.status === item.value))
          .length,
      }))}
    />
  );

  return (
    <div className={signal ? 'ws-section' : 'space-y-4'}>
      <WorkspaceHeader
        search={search}
        onSearch={onSearch}
        sorts={taskSorts}
        sort={sort}
        onSort={changeSort}
        view={view === 'calendar' ? 'grid' : 'list'}
        onView={(next) => setView(next === 'grid' ? 'calendar' : 'list')}
        filter={signal ? filterTabs : undefined}
      />
      <WorkspaceToolbar
        sectionTabs={sectionTabs}
        view={view === 'calendar' ? 'grid' : 'list'}
        onView={(next) => setView(next === 'grid' ? 'calendar' : 'list')}
        action={
          <Button
            onClick={() => openCreate(view === 'calendar' ? dateInputValue(new Date()) : undefined)}
          >
            Новая задача
          </Button>
        }
      />

      {signal ? null : filterTabs}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {tasks.isPending ? <LoadingRows rows={6} /> : null}
      {tasks.isError ? (
        <ErrorState
          message={toRussianError(tasks.error, 'Не удалось загрузить задачи')}
          onRetry={() => void tasks.refetch()}
        />
      ) : null}

      {!tasks.isPending && !tasks.isError ? (
        view === 'calendar' ? (
          <TaskCalendar
            month={month}
            // The calendar always shows every task in the month: completed rows stay visible
            // in their own green tone instead of disappearing behind the status filter.
            tasks={rows}
            onPrevMonth={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            onNextMonth={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            onOpen={openView}
            onCreate={(date) => openCreate(date)}
            onMove={(task, date) => moveMutation.mutate({ task, date })}
            onPaste={(task, date) => copyMutation.mutate({ task, date })}
            onToggleStatus={(task) =>
              statusMutation.mutate({
                task,
                status: task.status === 'done' ? 'open' : 'done',
              })
            }
            busy={moveMutation.isPending || copyMutation.isPending || statusMutation.isPending}
          />
        ) : (
          <div className={signal ? 'tasks-collection ws-task-list' : 'tasks-collection space-y-2'}>
            {signal && sortedRows.length === 0 ? (
              <div className="ws-empty">
                <b>Задач нет</b>
                <span>Добавьте первую задачу или измените фильтр.</span>
              </div>
            ) : null}
            {sortedRows.map((task) => (
              <TaskCompactRow
                key={task.id}
                task={task}
                now={now}
                onOpen={() => openView(task)}
                onToggleStatus={() =>
                  statusMutation.mutate({
                    task,
                    status: task.status === 'done' ? 'open' : 'done',
                  })
                }
                onDelete={() => setDeleteTarget(task)}
                busy={statusMutation.isPending}
              />
            ))}
          </div>
        )
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Удалить задачу?"
        description={
          deleteTarget?.seriesId
            ? 'Все задачи этой серии переместятся в архив; вернуть можно будет всю серию.'
            : 'Задача переместится в архив, откуда её можно вернуть.'
        }
        confirmAriaLabel="Подтвердить удаление задачи"
        cancelAriaLabel="Отменить удаление задачи"
        busy={deleteMutation.isPending}
        error={error}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {drawer ? (
        <TaskDialog
          task={drawer.task}
          initialDue={drawer.initialDue}
          onClose={closeDrawer}
          onSaved={invalidate}
          onDeleted={() => {
            invalidate();
            closeDrawer();
          }}
        />
      ) : null}
    </div>
  );
}
