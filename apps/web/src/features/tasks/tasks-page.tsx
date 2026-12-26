import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { CheckIcon, ClockIcon, FolderIcon } from '@/components/ui/icons';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { createTask, fetchTasks, updateTask } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { isTaskOverdue, localDateKey } from '@/lib/tasks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { Task, TaskStatus } from '@nexter/contracts';
import { TaskCalendar } from './task-calendar';
import { TaskDialog } from './task-dialog';
import { TaskCompactRow } from './task-row';
import { WorkspaceToolbar, WorkspaceViewToggle } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { SignalIcon } from '../workspace/signal-icons';
import { SignalConfirm } from '../workspace/signal-overlays';
import { addDays, todayKey } from '../workspace/signal-utils';
import './signal-tasks-fixes.css';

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

const signalTaskSorts: ReadonlyArray<{ value: TaskSort; label: string }> = [
  { value: 'due', label: 'По сроку' },
  { value: 'updated', label: 'По изменению' },
  { value: 'created', label: 'По созданию' },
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

function compareTasks(sort: TaskSort, direction: 'asc' | 'desc') {
  const multiplier = direction === 'asc' ? 1 : -1;
  return (left: Task, right: Task): number => {
    if (sort === 'due') {
      if (!left.dueAt && !right.dueAt) return 0;
      if (!left.dueAt) return 1;
      if (!right.dueAt) return -1;
      return left.dueAt.localeCompare(right.dueAt) * multiplier;
    }
    const field = sort === 'updated' ? 'updatedAt' : 'createdAt';
    return left[field].localeCompare(right[field]) * multiplier;
  };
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
  const [filter, setFilter] = useState<TaskFilter>(() => (signal ? 'all' : 'open'));
  const [sort, setSort] = useState<TaskSort>(signal ? 'due' : 'updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>(signal ? 'asc' : 'desc');
  const [drawer, setDrawer] = useState<TaskDrawerState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = view === 'calendar' ? monthRange(month) : null;
  const tasks = useQuery({
    queryKey: signal
      ? ['tasks', 'signal', search]
      : ['tasks', view, search, range?.from ?? null, range?.to ?? null],
    queryFn: () =>
      signal
        ? fetchTasks({ search: search || undefined, limit: 500 })
        : fetchTasks({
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
  const visibleRows = rows.filter((task) => {
    if (filter === 'all') return true;
    if (filter === 'done') return task.status === 'done';
    return task.status === 'open';
  });
  const sortedRows = [...visibleRows].sort(compareTasks(sort, direction));
  const now = new Date();

  function changeSort(next: TaskSort): void {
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
    const today = todayKey();
    const openCount = rows.filter((task) => task.status === 'open').length;
    const doneCount = rows.filter((task) => task.status === 'done').length;
    const overdueCount = rows.filter((task) => isTaskOverdue(task, now)).length;
    const noDateCount = rows.filter((task) => task.status === 'open' && !task.dueAt).length;
    const cancelledCount = rows.filter((task) => task.status === 'cancelled').length;
    const filterOptions = [
      { value: 'open' as const, label: 'Открытые', count: openCount },
      { value: 'done' as const, label: 'Выполненные', count: doneCount },
      { value: 'all' as const, label: 'Все задачи', count: rows.length },
    ];
    const controls = (
      <div className="ws-controls">
        <WorkspaceMenu
          label="Фильтр"
          signalIcon="filter"
          icon={null}
          value={filter}
          options={filterOptions}
          onChange={setFilter}
        />
        <WorkspaceMenu
          label="Сортировка"
          signalIcon="sortAsc"
          icon={null}
          value={sort}
          options={signalTaskSorts}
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
        <WorkspaceViewToggle
          value={view === 'calendar' ? 'grid' : 'list'}
          onChange={(next) => setView(next === 'grid' ? 'calendar' : 'list')}
        />
      </div>
    );

    const groups = [
      { id: 'overdue', label: 'Просрочено' },
      { id: 'today', label: 'Сегодня' },
      { id: 'tomorrow', label: 'Завтра' },
      { id: 'week', label: 'На этой неделе' },
      { id: 'later', label: 'Позже' },
      { id: 'nodate', label: 'Без срока' },
      { id: 'done', label: 'Выполнено' },
      ...(cancelledCount > 0 ? [{ id: 'cancelled', label: 'Отменено' }] : []),
    ].map((bucket) => {
      let bucketRows: Task[];
      if (bucket.id === 'done') {
        bucketRows = rows.filter((task) => task.status === 'done');
      } else if (bucket.id === 'cancelled') {
        bucketRows = rows.filter((task) => task.status === 'cancelled');
      } else {
        const open = rows.filter((task) => task.status === 'open');
        bucketRows = open.filter((task) => {
          const key = task.dueAt ? localDateKey(task.dueAt) : '';
          switch (bucket.id) {
            case 'overdue':
              return isTaskOverdue(task, now);
            case 'today':
              return key === today && !isTaskOverdue(task, now);
            case 'tomorrow':
              return key === addDays(today, 1);
            case 'week':
              return Boolean(key) && key > addDays(today, 1) && key <= addDays(today, 7);
            case 'later':
              return Boolean(key) && key > addDays(today, 7);
            default:
              return !key;
          }
        });
      }
      return {
        ...bucket,
        rows: bucketRows.sort(compareTasks(sort, direction)),
      };
    });
    const visibleGroups = groups.filter((bucket) => {
      if (filter === 'open') {
        return bucket.id !== 'done' && bucket.id !== 'cancelled' && bucket.rows.length > 0;
      }
      if (filter === 'done') return bucket.id === 'done' && bucket.rows.length > 0;
      return bucket.rows.length > 0;
    });

    const summaryStrip = (
      <div className="ws-list-summary" aria-label="Сводка задач" data-ws-tasks-summary>
        <div className="ws-stat">
          <small>Открытые</small>
          <b>{openCount}</b>
          <span>активные и на будущее</span>
        </div>
        <div className="ws-stat tone-overdue">
          <small>Просрочено</small>
          <b>{overdueCount}</b>
          <span>срок уже прошёл</span>
        </div>
        <div className="ws-stat tone-done">
          <small>Выполнено</small>
          <b>{doneCount}</b>
          <span>отмечены готовыми</span>
        </div>
        <div className="ws-stat tone-today">
          <small>Без срока</small>
          <b>{noDateCount}</b>
          <span>без даты срока</span>
        </div>
      </div>
    );

    const groupedList = (
      <div className="ws-task-groups" data-ws-task-groups>
        {visibleGroups.length === 0 ? (
          <div className="fa-empty ws-empty">
            <SignalIcon name="task" size={22} />
            <b>Задач нет</b>
            <span>
              {rows.length === 0
                ? 'Добавьте первую задачу.'
                : 'Измените фильтр или поиск, чтобы увидеть остальные задачи.'}
            </span>
          </div>
        ) : null}
        {visibleGroups.map((bucket) => (
          <section key={bucket.id} data-ws-group={bucket.id}>
            <div className="ws-group-head">
              <span className="ws-group-label">{bucket.label}</span>
              <span className="ws-group-count">{bucket.rows.length}</span>
            </div>
            <div className="ws-task-list">
              {bucket.rows.map((task) => (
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
          </section>
        ))}
      </div>
    );

    return (
      <div
        className={`fa-page ws-page ws-page-tasks ${
          view === 'calendar' ? 'ws-view-calendar' : 'ws-view-list'
        }`}
      >
        <WorkspaceHeader search={search} onSearch={onSearch} controls={controls} />
        <WorkspaceToolbar
          sectionTabs={sectionTabs}
          action={
            <button
              type="button"
              className="ws-btn primary"
              aria-label="Новая задача"
              onClick={() => openCreate(dateInputValue(new Date()))}
            >
              <SignalIcon name="plus" size={15} />
              <span>Новая задача</span>
            </button>
          }
        />

        {error ? (
          <p className="ws-inline-error" role="alert">
            <SignalIcon name="warning" size={14} /> {error}
          </p>
        ) : null}

        {tasks.isPending ? (
          <div className="ws-cal-card">
            <div className="ws-empty">
              <span>Загрузка задач…</span>
            </div>
          </div>
        ) : null}

        {tasks.isError ? (
          <div className="fa-empty ws-empty">
            <SignalIcon name="warning" size={22} />
            <b>Не удалось загрузить задачи</b>
            <span>{toRussianError(tasks.error, 'Не удалось загрузить задачи')}</span>
            <button type="button" className="ws-btn" onClick={() => void tasks.refetch()}>
              Повторить
            </button>
          </div>
        ) : null}

        {!tasks.isPending && !tasks.isError ? (
          view === 'calendar' ? (
            <>
              <TaskCalendar
                month={month}
                tasks={rows}
                onPrevMonth={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                onNextMonth={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                onToday={() => {
                  const nowDate = new Date();
                  setMonth(new Date(nowDate.getFullYear(), nowDate.getMonth(), 1));
                }}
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
              {summaryStrip}
              <section className="ws-all-tasks" aria-label="Все задачи по срокам">
                <div className="ws-all-tasks-head">
                  <div>
                    <h3 className="ws-group-label">Все задачи по срокам</h3>
                    <span className="ws-all-tasks-sub">
                      Просроченные из прошлых месяцев и задачи без срока всегда доступны здесь
                    </span>
                  </div>
                  <span className="ws-group-count">{visibleRows.length}</span>
                </div>
                {groupedList}
              </section>
            </>
          ) : (
            <>
              {summaryStrip}
              {groupedList}
            </>
          )
        ) : null}

        <SignalConfirm
          open={Boolean(deleteTarget)}
          title="Удалить задачу?"
          description={
            deleteTarget?.seriesId
              ? 'Все задачи этой серии переместятся в архив; вернуть можно будет всю серию.'
              : 'Задача будет удалена без возможности восстановления.'
          }
          confirmLabel="Удалить"
          cancelLabel="Отмена"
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

  const filterTabs = (
    <FilterTabs
      value={filter}
      onChange={setFilter}
      ariaLabel="Фильтр задач"
      options={taskFilters.map((item) => ({
        ...item,
        icon: taskFilterIcons[item.value],
        count: rows.filter((task) => (item.value === 'all' ? true : task.status === item.value))
          .length,
      }))}
    />
  );

  return (
    <div className="space-y-4">
      <WorkspaceHeader
        search={search}
        onSearch={onSearch}
        sorts={taskSorts}
        sort={sort}
        onSort={changeSort}
        view={view === 'calendar' ? 'grid' : 'list'}
        onView={(next) => setView(next === 'grid' ? 'calendar' : 'list')}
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

      {filterTabs}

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
          <div className="tasks-collection space-y-2">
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
