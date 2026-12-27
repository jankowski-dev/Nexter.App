import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import {
  createHabit,
  fetchDashboardSummary,
  fetchFinanceAccounts,
  fetchFinanceDashboardAccounts,
  fetchFinanceFxRates,
  fetchFinanceSummary,
  fetchHabits,
  fetchNotes,
  fetchNotifications,
  fetchTasks,
  markAllNotificationsRead,
  refreshFinanceFxRates,
  updateHabit,
  updateNote,
  updateTask,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { Habit, Note, NotificationsResponse, Task } from '@nexter/contracts';
import { TaskDialog } from '../tasks/task-dialog';
import { NoteDrawer } from '../notes/note-drawer';
import { ManualOperationDialog } from '../operations/manual-operation-dialog';
import { useRuntimeSettings } from '../settings/use-settings';
import { useNotificationsPanel } from '../notifications/notifications-panel-context';
import { dashboardTasksForToday, findUsdRate } from './dashboard-utils';
import { SignalDashboard } from './signal-dashboard';

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const { open: openNotifications } = useNotificationsPanel();
  const [taskDrawer, setTaskDrawer] = useState<{ task: Task | null } | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [noteDrawer, setNoteDrawer] = useState<{ note: Note | null } | null>(null);
  const [manualOperationOpen, setManualOperationOpen] = useState(false);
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
    queryFn: () => fetchFinanceSummary({ month: monthKey, months: 6 }),
    refetchInterval: dashboardPoll * 6,
  });
  const accounts = useQuery({
    queryKey: ['dashboard-finance-accounts'],
    queryFn: fetchFinanceAccounts,
    refetchInterval: dashboardPoll * 6,
  });
  const dashboardAccounts = useQuery({
    queryKey: ['finance-dashboard-accounts'],
    queryFn: fetchFinanceDashboardAccounts,
    refetchInterval: dashboardPoll * 6,
  });
  const rates = useQuery({
    queryKey: ['dashboard-finance-rates'],
    queryFn: fetchFinanceFxRates,
    refetchInterval: dashboardPoll * 6,
  });
  const tasks = useQuery({
    queryKey: ['dashboard-tasks'],
    queryFn: () => fetchTasks({ limit: 500 }),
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
    queryFn: () => fetchNotes({ limit: 50 }),
    refetchInterval: Math.max(60_000, dashboardPoll * 6),
  });
  const refreshRates = useMutation({
    mutationFn: refreshFinanceFxRates,
    onSuccess: (data) => {
      queryClient.setQueryData(['dashboard-finance-rates'], data);
      void rates.refetch();
    },
  });
  const ratesRefreshTried = useRef(false);
  useEffect(() => {
    if (ratesRefreshTried.current || rates.isPending || rates.isError || !rates.data) return;
    if (rates.data.rates.length > 0 && !rates.data.stale) return;
    ratesRefreshTried.current = true;
    refreshRates.mutate();
  }, [rates.data, rates.isPending, rates.isError, refreshRates]);

  const invalidateTasks = () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
  };
  const invalidateHabits = () => {
    void queryClient.invalidateQueries({ queryKey: ['habits'] });
  };
  const invalidateNotes = () => {
    void queryClient.invalidateQueries({ queryKey: ['notes'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-notes'] });
  };

  const pinNote = useMutation({
    mutationFn: (note: Note) => updateNote(note.id, { pinned: !note.pinned }),
    onSuccess: () => {
      setError(null);
      invalidateNotes();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось изменить заметку')),
  });

  const statusMutation = useMutation({
    mutationFn: (task: Task) =>
      updateTask(task.id, { status: task.status === 'done' ? 'open' : 'done' }),
    onSuccess: () => {
      setError(null);
      invalidateTasks();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось изменить задачу')),
  });
  const deleteTaskMutation = useMutation({
    mutationFn: (task: Task) => updateTask(task.id, { archived: true }),
    onSuccess: () => {
      setError(null);
      setTaskToDelete(null);
      invalidateTasks();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить задачу')),
  });
  const readAllNotifications = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.setQueryData<NotificationsResponse | undefined>(
        ['dashboard-notifications'],
        (current) =>
          current
            ? {
                ...current,
                unreadCount: 0,
                data: current.data.map((notification) =>
                  notification.readAt
                    ? notification
                    : { ...notification, readAt: new Date().toISOString() },
                ),
              }
            : current,
      );
      queryClient.setQueryData(['notifications-unread-count'], { count: 0 });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
      setError(null);
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось отметить уведомления прочитанными')),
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
  const todayTasks = dashboardTasksForToday(taskRows);
  const usdRate = findUsdRate(rates.data?.rates);
  const selectedIds = new Set(dashboardAccounts.data?.accountIds ?? []);
  const selectedAccounts = (accounts.data?.accounts ?? []).filter(
    (account) => !account.archivedAt && selectedIds.has(account.id),
  );
  const habitRows = habits.data?.data ?? [];
  const visibleHabits = habitRows.filter((habit) =>
    showArchivedHabits ? Boolean(habit.archivedAt) : !habit.archivedAt,
  );
  const financeLoading = finance.isPending || accounts.isPending || dashboardAccounts.isPending;
  const financeError =
    finance.isError || accounts.isError || dashboardAccounts.isError
      ? toRussianError(
          finance.error ?? accounts.error ?? dashboardAccounts.error,
          'Не удалось загрузить финансы',
        )
      : undefined;
  const retryFinance = () => {
    void finance.refetch();
    void accounts.refetch();
    void dashboardAccounts.refetch();
    void rates.refetch();
  };

  const taskError = tasks.isError
    ? toRussianError(tasks.error, 'Не удалось загрузить задачи')
    : null;
  const habitError = habits.isError
    ? toRussianError(habits.error, 'Не удалось загрузить привычки')
    : null;

  const invalidateFinance = () => {
    void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-finance'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-finance-accounts'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-dashboard-accounts'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-accounts'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['finance-statistics'] });
  };

  const overlays = (
    <>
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

      <ConfirmDialog
        open={Boolean(taskToDelete)}
        title="Удалить задачу?"
        description="Задача переместится в архив, откуда её можно вернуть."
        busy={deleteTaskMutation.isPending}
        error={taskToDelete ? error : null}
        onConfirm={() => {
          if (taskToDelete) deleteTaskMutation.mutate(taskToDelete);
        }}
        onCancel={() => setTaskToDelete(null)}
      />

      {taskDrawer ? (
        <TaskDialog
          task={taskDrawer.task}
          onClose={() => setTaskDrawer(null)}
          onSaved={invalidateTasks}
          onDeleted={() => {
            invalidateTasks();
            setTaskDrawer(null);
          }}
        />
      ) : null}

      {noteDrawer ? (
        <NoteDrawer
          note={noteDrawer.note}
          onClose={() => setNoteDrawer(null)}
          onSaved={invalidateNotes}
          onDeleted={() => {
            invalidateNotes();
            setNoteDrawer(null);
          }}
        />
      ) : null}
    </>
  );

  const activeAccountCount = (accounts.data?.accounts ?? []).filter(
    (account) => !account.archivedAt,
  ).length;
  return (
    <>
      <SignalDashboard
        summary={summary.data}
        summaryLoading={summary.isPending}
        summaryError={
          summary.isError
            ? toRussianError(summary.error, 'Не удалось загрузить капитал')
            : undefined
        }
        onRetrySummary={() => void summary.refetch()}
        finance={finance.data}
        financeLoading={financeLoading}
        financeError={financeError}
        onRetryFinance={retryFinance}
        selectedAccounts={selectedAccounts}
        totalAccountsCount={activeAccountCount}
        emptyAccountSelection={!dashboardAccounts.isPending && selectedIds.size === 0}
        usdRate={usdRate}
        tasks={todayTasks}
        tasksLoading={tasks.isPending}
        taskError={taskError ?? undefined}
        onRetryTasks={() => void tasks.refetch()}
        onOpenTask={(task) => setTaskDrawer({ task })}
        onNewTask={() => setTaskDrawer({ task: null })}
        onToggleTask={(task) => statusMutation.mutate(task)}
        onDeleteTask={(task) => setTaskToDelete(task)}
        taskBusy={statusMutation.isPending}
        habits={visibleHabits}
        habitsLoading={habits.isPending}
        habitsError={habitError ?? undefined}
        onRetryHabits={() => void habits.refetch()}
        showArchivedHabits={showArchivedHabits}
        onToggleArchivedHabits={() => setShowArchivedHabits((value) => !value)}
        onOpenHabit={openHabit}
        onResetHabit={(habit) => resetHabit.mutate(habit)}
        onRestoreHabit={(habit) => restoreHabit.mutate(habit)}
        onDeleteHabit={(habit) => setHabitToDelete(habit)}
        habitBusy={resetHabit.isPending || restoreHabit.isPending || archiveHabit.isPending}
        notes={notes.data?.data ?? []}
        notesLoading={notes.isPending}
        notesError={
          notes.isError ? toRussianError(notes.error, 'Не удалось загрузить заметки') : undefined
        }
        onRetryNotes={() => void notes.refetch()}
        onOpenNote={(note) => setNoteDrawer({ note })}
        onNewNote={() => setNoteDrawer({ note: null })}
        onTogglePin={(note) => pinNote.mutate(note)}
        notifications={notifications.data?.data ?? []}
        unreadCount={notifications.data?.unreadCount ?? 0}
        notificationsLoading={notifications.isPending}
        notificationsError={
          notifications.isError
            ? toRussianError(notifications.error, 'Не удалось загрузить уведомления')
            : undefined
        }
        onRetryNotifications={() => void notifications.refetch()}
        onReadAllNotifications={() => readAllNotifications.mutate()}
        readingNotifications={readAllNotifications.isPending}
        onOpenAllNotifications={openNotifications}
        onNewOperation={() => setManualOperationOpen(true)}
        error={error}
      />
      {manualOperationOpen ? (
        <ManualOperationDialog
          open
          onClose={() => setManualOperationOpen(false)}
          onSaved={invalidateFinance}
        />
      ) : null}
      {overlays}
    </>
  );
}
