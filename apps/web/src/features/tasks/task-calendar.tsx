import type { Task } from '@nexter/contracts';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon } from '@/components/ui/icons';
import { TaskStatusLegend } from './task-legend';
import { isTaskOverdue, taskTimeLabel } from '@/lib/tasks';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useState, type DragEvent } from 'react';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthTitle(date: Date): string {
  return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

function signalMonthTitle(date: Date): string {
  const value = date
    .toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    .replace(' г.', '');
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function taskTone(task: Task, now: Date): string {
  if (task.status === 'done') return 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]';
  if (task.status === 'cancelled') return 'border-zinc-200 bg-zinc-100 text-zinc-500';
  if (isTaskOverdue(task, now)) return 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]';
  return 'border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1]';
}

function signalTaskTone(task: Task, now: Date): 'done' | 'cancelled' | 'overdue' | 'open' {
  if (task.status === 'done') return 'done';
  if (task.status === 'cancelled') return 'cancelled';
  return isTaskOverdue(task, now) ? 'overdue' : 'open';
}

export function TaskCalendar({
  month,
  tasks,
  onPrevMonth,
  onNextMonth,
  onOpen,
  onCreate,
  onMove,
  onPaste,
  onToggleStatus,
  busy,
}: {
  month: Date;
  tasks: Task[];
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onOpen: (task: Task) => void;
  onCreate: (date: string) => void;
  onMove: (task: Task, date: string) => void;
  onPaste: (task: Task, date: string) => void;
  onToggleStatus: (task: Task) => void;
  busy: boolean;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
  const todayKey = dateKey(new Date());
  const now = new Date();

  const byDate = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!task.dueAt) continue;
    const key = dateKey(new Date(task.dueAt));
    const list = byDate.get(key) ?? [];
    list.push(task);
    byDate.set(key, list);
  }
  for (const list of byDate.values()) {
    list.sort((left, right) => {
      const leftTime = taskTimeLabel(left.dueAt, left.dueHasTime);
      const rightTime = taskTimeLabel(right.dueAt, right.dueHasTime);
      if (leftTime && rightTime) return leftTime.localeCompare(rightTime);
      if (leftTime) return -1;
      if (rightTime) return 1;
      return 0;
    });
  }

  const cellDropHandlers = (key: string | null, inMonth: boolean) => ({
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      if (!key || !inMonth) return;
      event.preventDefault();
      event.dataTransfer.dropEffect =
        event.altKey || event.ctrlKey || event.metaKey ? 'copy' : 'move';
      setDragOver(key);
    },
    onDragLeave: () => setDragOver(null),
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      if (!key || !inMonth) return;
      event.preventDefault();
      setDragOver(null);
      const taskId = event.dataTransfer.getData('text/task-id');
      const task = tasks.find((item) => item.id === taskId);
      if (!task) return;
      if (event.altKey || event.ctrlKey || event.metaKey) {
        onPaste(task, key);
      } else {
        onMove(task, key);
      }
    },
  });

  const renderCell = (index: number) => {
    const dayNumber = index - offset + 1;
    const inMonth = dayNumber >= 1 && dayNumber <= daysInMonth;
    const date = new Date(year, monthIndex, dayNumber);
    const key = inMonth ? dateKey(date) : null;
    const dayTasks = key ? (byDate.get(key) ?? []) : [];
    const isToday = key === todayKey;

    if (signal) {
      const col = index % 7;
      return (
        <div
          key={index}
          data-date={key ?? undefined}
          data-col={col}
          className={`ws-cal-day ${inMonth ? '' : 'out'} ${isToday ? 'today' : ''} ${
            dragOver !== null && dragOver === key ? 'drag-over' : ''
          }`}
          {...cellDropHandlers(key, inMonth)}
        >
          <div className="ws-cal-daynum">
            <span className="ws-daynum">{date.getDate()}</span>
            {inMonth && key ? (
              <button
                type="button"
                aria-label={`Создать задачу на ${key}`}
                title={`Создать задачу на ${key}`}
                className="ws-cal-add"
                onClick={(event) => {
                  event.stopPropagation();
                  onCreate(key);
                }}
              >
                +
              </button>
            ) : null}
          </div>
          {inMonth && key ? (
            <div className="ws-cal-chips">
              {dayTasks.map((task) => {
                const time = taskTimeLabel(task.dueAt, task.dueHasTime);
                const done = task.status === 'done';
                const tone = signalTaskTone(task, now);
                return (
                  <div
                    key={task.id}
                    draggable
                    data-task-id={task.id}
                    data-task-status={task.status}
                    data-task-tone={tone}
                    title={`${task.title}${time ? ` · ${time}` : ''} · Alt/Ctrl + перетаскивание — копия`}
                    className={`ws-cal-task tone-${tone} ${
                      draggingId === task.id ? 'dragging' : ''
                    } ${busy ? 'cursor-wait' : ''}`}
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/task-id', task.id);
                      event.dataTransfer.effectAllowed = 'copyMove';
                      setDraggingId(task.id);
                    }}
                    onDragEnd={() => setDraggingId(null)}
                  >
                    <button
                      type="button"
                      className="ws-cal-task-main"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(task);
                      }}
                    >
                      <span className="ws-cal-task-title">{task.title}</span>
                      <span className="ws-cal-task-time">
                        <ClockIcon className="h-2.5 w-2.5 shrink-0" />
                        {time || 'Без времени'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-task-complete
                      aria-label={done ? 'Вернуть задачу в работу' : 'Завершить задачу'}
                      title={done ? 'Вернуть в работу' : 'Завершить'}
                      disabled={busy}
                      className="ws-cal-check"
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleStatus(task);
                      }}
                    >
                      {done ? <CheckIcon className="h-3 w-3" /> : null}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      );
    }

    return (
      <div
        key={index}
        data-date={key ?? undefined}
        className={`ui-calendar-day min-h-28 border-b border-r border-zinc-200 p-1.5 align-top ${
          inMonth ? 'bg-white' : 'bg-zinc-50/60'
        } ${dragOver !== null && dragOver === key ? 'bg-emerald-50' : ''}`}
        {...cellDropHandlers(key, inMonth)}
      >
        {inMonth && key ? (
          <>
            <div className="flex items-center justify-between gap-1">
              <span
                className={`ui-calendar-daynum flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs ${
                  isToday
                    ? `${studio ? 'bg-[#6c4cf1]' : 'bg-emerald-700'} font-semibold text-white`
                    : 'text-zinc-500'
                }`}
              >
                {dayNumber}
              </span>
              <button
                type="button"
                aria-label={`Создать задачу на ${key}`}
                className="ui-calendar-add rounded px-1 text-sm text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                onClick={(event) => {
                  event.stopPropagation();
                  onCreate(key);
                }}
              >
                +
              </button>
            </div>
            <div className="mt-1 space-y-1">
              {dayTasks.map((task) => {
                const time = taskTimeLabel(task.dueAt, task.dueHasTime);
                const done = task.status === 'done';
                return (
                  <div
                    key={task.id}
                    draggable
                    data-task-id={task.id}
                    data-task-status={task.status}
                    data-task-tone={
                      done
                        ? 'done'
                        : task.status === 'cancelled'
                          ? 'cancelled'
                          : isTaskOverdue(task, now)
                            ? 'overdue'
                            : 'open'
                    }
                    title={`${task.title}${time ? ` · ${time}` : ''} · Alt/Ctrl + перетаскивание — копия`}
                    className={`ui-calendar-task flex min-h-[50px] w-full items-center gap-1.5 rounded-lg border px-1.5 py-1 text-xs ${taskTone(
                      task,
                      now,
                    )} ${draggingId === task.id ? 'opacity-50' : ''} ${
                      busy ? 'cursor-wait' : 'cursor-grab'
                    }`}
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/task-id', task.id);
                      event.dataTransfer.effectAllowed = 'copyMove';
                      setDraggingId(task.id);
                    }}
                    onDragEnd={() => setDraggingId(null)}
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 flex-col items-start text-left"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(task);
                      }}
                    >
                      <span className="line-clamp-2 text-[11px] font-medium leading-[14px]">
                        {task.title}
                      </span>
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-normal leading-3 opacity-75">
                        <ClockIcon className="h-3 w-3 shrink-0" />
                        {time || 'Без времени'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-task-complete
                      aria-label={done ? 'Вернуть задачу в работу' : 'Завершить задачу'}
                      title={done ? 'Вернуть в работу' : 'Завершить'}
                      disabled={busy}
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current transition ${
                        done ? 'bg-white/80' : 'bg-white/50 opacity-70 hover:opacity-100'
                      }`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleStatus(task);
                      }}
                    >
                      {done ? <CheckIcon className="h-3 w-3" /> : null}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </div>
    );
  };

  if (signal) {
    return (
      <div className="ws-cal-card">
        <div className="ws-cal-top">
          <div className="ws-cal-nav">
            <button
              type="button"
              aria-label="Предыдущий месяц"
              title="Предыдущий месяц"
              onClick={onPrevMonth}
              className="ws-icon-btn"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <div className="ws-cal-month">{signalMonthTitle(month)}</div>
            <button
              type="button"
              aria-label="Следующий месяц"
              title="Следующий месяц"
              onClick={onNextMonth}
              className="ws-icon-btn"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="ws-cal-legend">
            <TaskStatusLegend />
          </div>
        </div>
        <div className="ws-cal-week">
          {WEEKDAYS.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="ws-cal-grid">
          {Array.from({ length: cells }, (_, index) => renderCell(index))}
        </div>
      </div>
    );
  }

  return (
    <div className="ui-calendar rounded-xl bg-white p-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label="Предыдущий месяц"
          title="Предыдущий месяц"
          onClick={onPrevMonth}
          className="ui-calendar-nav flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
        >
          <ChevronLeftIcon />
        </button>
        <div className="ui-calendar-month text-sm font-medium capitalize text-zinc-700">
          {monthTitle(month)}
        </div>
        <button
          type="button"
          aria-label="Следующий месяц"
          title="Следующий месяц"
          onClick={onNextMonth}
          className="ui-calendar-nav flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
        >
          <ChevronRightIcon />
        </button>
        <div className="ml-auto">
          <TaskStatusLegend />
        </div>
      </div>

      <div className="mt-2 grid grid-cols-7 border-l border-t border-zinc-200">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="ui-calendar-weekday border-b border-r border-zinc-200 bg-zinc-50 px-2 py-1.5 text-center text-xs font-medium text-zinc-500"
          >
            {day}
          </div>
        ))}
        {Array.from({ length: cells }, (_, index) => renderCell(index))}
      </div>
    </div>
  );
}
