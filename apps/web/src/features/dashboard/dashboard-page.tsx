import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import {
  createHabit,
  fetchDashboardSummary,
  fetchFinanceAccounts,
  fetchFinanceFxRates,
  fetchFinanceSummary,
  fetchHabits,
  fetchNotes,
  fetchNotifications,
  fetchTasks,
  updateHabit,
  updateTask,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import type { Habit, Task } from '@nexter/contracts';
import { TaskCompactRow } from '../tasks/task-row';
import { TaskDialog } from '../tasks/task-dialog';
import { useRuntimeSettings } from '../settings/use-settings';
import { endOfTodayIso, findUsdRate, openTasksForToday, taskProgress } from './dashboard-utils';
import { TaskAquarium } from './task-aquarium';
import { CapitalCard, FinanceCard } from './dashboard-metrics';
import { NotesCard, NotificationsCard } from './dashboard-feed';

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function habitDays(startedOn: string): number {
  const start = new Date(`${startedOn}T12:00:00`);
  const today = new Date();
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.max(1, Math.floor((todayDay - startDay) / 86_400_000) + 1);
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const [taskDrawer, setTaskDrawer] = useState<{
    task: Task;
    startWithDelete?: boolean;
  } | null>(null);
  const [habitForm, setHabitForm] = useState<{ habit?: Habit } | null>(null);
  const [habitName, setHabitName] = useState('');
  const [habitStartedOn, setHabitStartedOn] = useState(localDateKey);
  const [habitToDelete, setHabitToDelete] = useState<Habit | null>(null);
  const [showArchivedHabits, setShowArchivedHabits] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const runtime = useRuntimeSettings();
  const dashboardPoll = runtime.dashboardPollSeconds * 1000;

  const monthKey = currentMonthKey();
  const summary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
    refetchInterval: dashboardPoll,
  });
  const finance = useQuery({
    queryKey: ['dashboard-finance', monthKey],
    queryFn: () => fetchFinanceSummary({ month: monthKey, months: 1 }),
    refetchInterval: dashboardPoll * 6,
  });
  const accounts = useQuery({
    queryKey: ['dashboard-finance-accounts'],
    queryFn: fetchFinanceAccounts,
    refetchInterval: dashboardPoll * 6,
  });
  const rates = useQuery({
    queryKey: ['dashboard-finance-rates'],
    queryFn: fetchFinanceFxRates,
    refetchInterval: dashboardPoll * 6,
  });
  const tasks = useQuery({
    queryKey: ['dashboard-tasks'],
    queryFn: () => fetchTasks({ to: endOfTodayIso(), limit: 500 }),
    refetchInterval: dashboardPoll * 3,
  });
  const habits = useQuery({
    queryKey: ['habits', showArchivedHabits],
    queryFn: () => fetchHabits(showArchivedHabits),
    refetchInterval: dashboardPoll * 6,
  });
  const notifications = useQuery({
    queryKey: ['dashboard-notifications'],
    queryFn: () => fetchNotifications(5),
    refetchInterval: runtime.notificationsPollSeconds * 1000,
  });
  const notes = useQuery({
    queryKey: ['dashboard-notes'],
    queryFn: () => fetchNotes({ limit: 5 }),
    refetchInterval: Math.max(60_000, dashboardPoll * 6),
  });

  const invalidateTasks = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
  };
  const invalidateHabits = () => {
    void queryClient.invalidateQueries({ queryKey: ['habits'] });
  };

  const statusMutation = useMutation({
    mutationFn: (task: Task) =>
      updateTask(task.id, { status: task.status === 'done' ? 'open' : 'done' }),
    onSuccess: () => {
      setError(null);
      invalidateTasks();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось изменить задачу')),
  });
  const saveHabit = useMutation({
    mutationFn: () => {
      const name = habitName.trim();
      if (!name || !habitStartedOn) throw new Error('Заполните название и дату');
      if (habitForm?.habit) {
        return updateHabit(habitForm.habit.id, { name, startedOn: habitStartedOn });
      }
      return createHabit({ name, startedOn: habitStartedOn });
    },
    onSuccess: () => {
      setHabitForm(null);
      setError(null);
      invalidateHabits();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сохранить привычку')),
  });
  const resetHabit = useMutation({
    mutationFn: (habit: Habit) => updateHabit(habit.id, { startedOn: localDateKey() }),
    onSuccess: () => {
      setError(null);
      invalidateHabits();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сбросить привычку')),
  });
  const archiveHabit = useMutation({
    mutationFn: (habit: Habit) => updateHabit(habit.id, { archived: true }),
    onSuccess: () => {
      setHabitToDelete(null);
      setError(null);
      invalidateHabits();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить привычку')),
  });
  const restoreHabit = useMutation({
    mutationFn: (habit: Habit) => updateHabit(habit.id, { archived: false }),
    onSuccess: () => {
      setError(null);
      invalidateHabits();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось восстановить привычку')),
  });

  function openHabit(habit?: Habit) {
    setHabitForm({ habit });
    setHabitName(habit?.name ?? '');
    setHabitStartedOn(habit?.startedOn ?? localDateKey());
    setError(null);
  }

  const taskRows = tasks.data?.data ?? [];
  const progress = taskProgress(taskRows);
  const openTasks = openTasksForToday(taskRows);
  const usdRate = findUsdRate(rates.data?.rates);
  const cashAccounts = accounts.data?.accounts ?? [];
  const habitRows = habits.data?.data ?? [];
  const visibleHabits = habitRows.filter((habit) =>
    showArchivedHabits ? Boolean(habit.archivedAt) : !habit.archivedAt,
  );

  const financeLoading = finance.isPending || accounts.isPending || rates.isPending;
  const financeError =
    finance.isError || accounts.isError || rates.isError
      ? toRussianError(
          finance.error ?? accounts.error ?? rates.error,
          'Не удалось загрузить финансы',
        )
      : undefined;
  const retryFinance = () => {
    void finance.refetch();
    void accounts.refetch();
    void rates.refetch();
  };

  const taskError = tasks.isError
    ? toRussianError(tasks.error, 'Не удалось загрузить задачи')
    : null;
  const habitError = habits.isError
    ? toRussianError(habits.error, 'Не удалось загрузить привычки')
    : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Дашборд" subtitle="Задачи, крипта, деньги и заметки на сегодня." />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[300px_minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Left column (mobile order: aquarium, capital, finance). */}
        <div className="md:col-start-1 md:row-start-1">
          {tasks.isPending ? (
            <Card className="h-[210px] animate-pulse bg-zinc-100" aria-label="Загрузка" />
          ) : taskError ? (
            <Card className="flex h-[210px] flex-col items-center justify-center gap-3">
              <span className="text-sm text-red-700">{taskError}</span>
              <Button
                variant="secondary"
                className="h-8 px-3 text-xs"
                onClick={() => void tasks.refetch()}
              >
                Повторить
              </Button>
            </Card>
          ) : (
            <TaskAquarium total={progress.total} done={progress.done} percent={progress.percent} />
          )}
        </div>

        <div className="md:col-start-1 md:row-start-2 [&>div]:h-full">
          <CapitalCard
            equityUsd={summary.data?.equityUsd ?? '0.00'}
            positiveUnrealizedUsd={summary.data?.positiveUnrealizedUsd ?? '0.00'}
            negativeUnrealizedUsd={summary.data?.negativeUnrealizedUsd ?? '0.00'}
            usdRate={usdRate}
            loading={summary.isPending}
            error={
              summary.isError
                ? toRussianError(summary.error, 'Не удалось загрузить капитал')
                : undefined
            }
            onRetry={() => void summary.refetch()}
          />
        </div>

        <div className="md:col-start-1 md:row-start-3 [&>div]:h-full">
          <FinanceCard
            accounts={cashAccounts}
            incomeBase={finance.data?.incomeBase ?? '0.00'}
            expenseBase={finance.data?.expenseBase ?? '0.00'}
            elapsedDays={new Date().getDate()}
            usdRate={usdRate}
            loading={financeLoading}
            error={financeError}
            onRetry={retryFinance}
          />
        </div>

        {/* Center column. */}
        <div className="md:col-start-2 md:row-start-1 [&>div]:h-full">
          <NotificationsCard
            notifications={notifications.data?.data ?? []}
            unreadCount={notifications.data?.unreadCount ?? 0}
            loading={notifications.isPending}
            error={
              notifications.isError
                ? toRussianError(notifications.error, 'Не удалось загрузить уведомления')
                : undefined
            }
            onRetry={() => void notifications.refetch()}
          />
        </div>

        {/* Right column (tablet: tasks then habits stacked with the center feeds). */}
        <div className="md:col-start-2 md:row-start-2 xl:col-start-3 xl:row-start-1 [&>div]:h-full">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Задачи на сегодня</CardTitle>
                <CardDescription>
                  Открытые задачи со сроком до конца сегодняшнего дня, включая просроченные.
                </CardDescription>
              </div>
              <Button variant="ghost" className="h-8 px-3 text-xs" asChild>
                <Link to="/tasks">Все задачи</Link>
              </Button>
            </div>
            <div className="mt-4 space-y-2">
              {tasks.isPending ? (
                <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />
              ) : taskError ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
                  <span className="text-sm text-red-700">{taskError}</span>
                  <Button
                    variant="secondary"
                    className="h-7 shrink-0 px-2 text-xs"
                    onClick={() => void tasks.refetch()}
                  >
                    Повторить
                  </Button>
                </div>
              ) : openTasks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
                  На сегодня задач нет.
                </p>
              ) : (
                openTasks.map((task) => (
                  <TaskCompactRow
                    key={task.id}
                    task={task}
                    now={new Date()}
                    onOpen={() => setTaskDrawer({ task })}
                    onToggleStatus={() => statusMutation.mutate(task)}
                    onDelete={() => setTaskDrawer({ task, startWithDelete: true })}
                    busy={statusMutation.isPending}
                  />
                ))
              )}
            </div>
          </Card>
        </div>

        <div className="md:col-start-2 md:row-start-3 xl:col-start-2 xl:row-start-2 [&>div]:h-full">
          <NotesCard
            notes={notes.data?.data ?? []}
            loading={notes.isPending}
            error={
              notes.isError
                ? toRussianError(notes.error, 'Не удалось загрузить заметки')
                : undefined
            }
            onRetry={() => void notes.refetch()}
          />
        </div>

        <div className="md:col-start-2 md:row-start-4 xl:col-start-3 xl:row-start-2 [&>div]:h-full">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Привычки</CardTitle>
                <CardDescription>
                  {showArchivedHabits
                    ? 'Архивные привычки. Восстановление возвращает счётчик.'
                    : 'Дни с указанной даты. Дата меняется при сбросе.'}
                </CardDescription>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  onClick={() => setShowArchivedHabits((value) => !value)}
                >
                  {showArchivedHabits ? 'Активные' : 'Архив'}
                </Button>
                {showArchivedHabits ? null : (
                  <Button className="h-8 px-3 text-xs" onClick={() => openHabit()}>
                    Добавить
                  </Button>
                )}
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {habits.isPending ? (
                <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />
              ) : habitError ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
                  <span className="text-sm text-red-700">{habitError}</span>
                  <Button
                    variant="secondary"
                    className="h-7 shrink-0 px-2 text-xs"
                    onClick={() => void habits.refetch()}
                  >
                    Повторить
                  </Button>
                </div>
              ) : visibleHabits.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">
                  {showArchivedHabits
                    ? 'Архив пуст.'
                    : 'Добавьте привычку и дату начала воздержания.'}
                </p>
              ) : (
                visibleHabits.map((habit) => (
                  <div
                    key={habit.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-zinc-900">
                        {habit.name}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                        {habit.archivedAt ? (
                          <Badge tone="neutral">Архив</Badge>
                        ) : (
                          <Badge tone="success">{habitDays(habit.startedOn)} дн.</Badge>
                        )}
                        <span>с {habit.startedOn.split('-').reverse().join('.')}</span>
                      </div>
                    </div>
                    {habit.archivedAt ? (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => openHabit(habit)}
                        >
                          Изменить
                        </Button>
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-xs"
                          onClick={() => restoreHabit.mutate(habit)}
                          disabled={restoreHabit.isPending}
                        >
                          Вернуть
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => resetHabit.mutate(habit)}
                          disabled={resetHabit.isPending}
                        >
                          Сбросить
                        </Button>
                        <Button
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                          onClick={() => openHabit(habit)}
                        >
                          Изменить
                        </Button>
                        <Button
                          variant="ghost"
                          className="h-8 w-8 p-0 text-zinc-400 hover:text-red-700"
                          aria-label={`Удалить привычку ${habit.name}`}
                          onClick={() => setHabitToDelete(habit)}
                        >
                          ✕
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <Drawer
        open={Boolean(habitForm)}
        onClose={() => setHabitForm(null)}
        title={habitForm?.habit ? 'Изменить привычку' : 'Новая привычка'}
        description="Название и дата начала воздержания. Изменение даты сбрасывает счётчик."
        footer={
          <>
            <Button variant="ghost" onClick={() => setHabitForm(null)}>
              Отмена
            </Button>
            <Button
              onClick={() => saveHabit.mutate()}
              disabled={saveHabit.isPending || !habitName.trim() || !habitStartedOn}
            >
              {saveHabit.isPending ? 'Сохраняю…' : 'Сохранить'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block text-sm text-zinc-600">
            Название
            <Input
              className="mt-1"
              value={habitName}
              onChange={(event) => setHabitName(event.target.value)}
              placeholder="Без сахара, без алкоголя…"
            />
          </label>
          <div className="block text-sm text-zinc-600">
            Дата начала воздержания
            <div className="mt-1">
              <DatePicker
                label="Дата начала воздержания"
                value={habitStartedOn}
                max={localDateKey()}
                onChange={setHabitStartedOn}
              />
            </div>
          </div>
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(habitToDelete)}
        title="Удалить привычку?"
        description="Привычка переместится в архив и не будет отображаться на дашборде."
        busy={archiveHabit.isPending}
        onConfirm={() => {
          if (habitToDelete) archiveHabit.mutate(habitToDelete);
        }}
        onCancel={() => setHabitToDelete(null)}
      />

      {taskDrawer ? (
        <TaskDialog
          task={taskDrawer.task}
          startWithDelete={taskDrawer.startWithDelete}
          onClose={() => setTaskDrawer(null)}
          onSaved={invalidateTasks}
          onDeleted={() => {
            invalidateTasks();
            setTaskDrawer(null);
          }}
        />
      ) : null}
    </div>
  );
}
