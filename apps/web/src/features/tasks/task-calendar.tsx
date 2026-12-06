import type { Task } from '@nexter/contracts';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { TaskStatusLegend } from './task-legend';
import { isTaskOverdue, taskTimeLabel } from '@/lib/tasks';
import { useStudioDesign } from '@/lib/design';
import { useState } from 'react';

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

function taskTone(task: Task, now: Date): string {
  if (task.status === 'done') return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  if (task.status === 'cancelled') return 'border-zinc-200 bg-zinc-50 text-zinc-500';
  if (isTaskOverdue(task, now)) return 'border-red-300 bg-red-50 text-red-800';
  return 'border-sky-300 bg-sky-50 text-sky-800';
}

export function TaskCalendar({
  month,
  tasks,
  onPrevMonth,
  onNextMonth,
  onOpen,
  onDuplicate,
  onCreate,
  onMove,
  busy,
}: {
  month: Date;
  tasks: Task[];
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onOpen: (task: Task) => void;
  onDuplicate: (task: Task) => void;
  onCreate: (date: string) => void;
  onMove: (task: Task, date: string) => void;
  busy: boolean;
}) {
  const studio = useStudioDesign();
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

  return (
    <div className="ui-calendar rounded-xl bg-white p-3 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label="Предыдущий месяц"
          title="Предыдущий месяц"
          onClick={onPrevMonth}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
        >
          <ChevronLeftIcon />
        </button>
        <div className="text-sm font-medium capitalize text-zinc-700">{monthTitle(month)}</div>
        <button
          type="button"
          aria-label="Следующий месяц"
          title="Следующий месяц"
          onClick={onNextMonth}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900"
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
            className="border-b border-r border-zinc-200 bg-zinc-50 px-2 py-1.5 text-center text-xs font-medium text-zinc-500"
          >
            {day}
          </div>
        ))}
        {Array.from({ length: cells }, (_, index) => {
          const dayNumber = index - offset + 1;
          const inMonth = dayNumber >= 1 && dayNumber <= daysInMonth;
          const date = inMonth ? new Date(year, monthIndex, dayNumber) : null;
          const key = date ? dateKey(date) : null;
          const dayTasks = key ? (byDate.get(key) ?? []) : [];
          const isToday = key === todayKey;

          return (
            <div
              key={index}
              data-date={key ?? undefined}
              className={`min-h-28 border-b border-r border-zinc-200 p-1.5 align-top ${
                inMonth ? 'bg-white' : 'bg-zinc-50/60'
              } ${dragOver === key ? 'bg-emerald-50' : ''}`}
              onDragOver={(event) => {
                if (!key || !inMonth) return;
                event.preventDefault();
                setDragOver(key);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(event) => {
                if (!key || !inMonth) return;
                event.preventDefault();
                setDragOver(null);
                const taskId = event.dataTransfer.getData('text/task-id');
                const task = tasks.find((item) => item.id === taskId);
                if (task) onMove(task, key);
              }}
            >
              {inMonth && key ? (
                <>
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs ${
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
                      className="rounded px-1 text-sm text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                      onClick={() => onCreate(key)}
                    >
                      +
                    </button>
                  </div>
                  <div className="mt-1 space-y-1">
                    {dayTasks.map((task) => {
                      const time = taskTimeLabel(task.dueAt, task.dueHasTime);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          draggable
                          data-task-id={task.id}
                          title={`${task.title} · правый клик — копия на следующий день`}
                          className={`w-full rounded border px-1.5 py-1 text-left text-xs ${taskTone(
                            task,
                            now,
                          )} ${draggingId === task.id ? 'opacity-50' : ''} ${
                            busy ? 'cursor-wait' : 'cursor-grab'
                          }`}
                          onClick={() => onOpen(task)}
                          onContextMenu={(event) => {
                            event.preventDefault();
                            onDuplicate(task);
                          }}
                          onDragStart={(event) => {
                            event.dataTransfer.setData('text/task-id', task.id);
                            event.dataTransfer.effectAllowed = 'move';
                            setDraggingId(task.id);
                          }}
                          onDragEnd={() => setDraggingId(null)}
                        >
                          <span className="flex items-start gap-1">
                            {time ? (
                              <span className="mt-px shrink-0 rounded bg-white/80 px-1 font-mono text-[10px] font-semibold text-zinc-800 shadow-sm">
                                {time}
                              </span>
                            ) : null}
                            <span className="min-w-0 flex-1 truncate">
                              {task.status === 'done' ? '✓ ' : ''}
                              {task.title}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
