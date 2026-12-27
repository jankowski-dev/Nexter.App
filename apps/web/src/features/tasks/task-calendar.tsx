import type { Task } from '@nexter/contracts';
import { useSignalKeyHandler } from '../workspace/signal-overlays';
import { SignalIcon } from '../workspace/signal-icons';
import {
  WEEKDAYS_SHORT,
  fmtDayMonth,
  monthCells,
  pad2,
  todayKey as currentTodayKey,
} from '../workspace/signal-utils';
import { isTaskOverdue, taskTimeLabel } from '@/lib/tasks';
import { useEffect, useState, type DragEvent } from 'react';

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function signalTaskTone(task: Task, now: Date): 'done' | 'cancelled' | 'overdue' | 'open' {
  if (task.status === 'done') return 'done';
  if (task.status === 'cancelled') return 'cancelled';
  return isTaskOverdue(task, now) ? 'overdue' : 'open';
}

export interface TaskCalendarProps {
  month: Date;
  tasks: Task[];
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday?: () => void;
  onOpen: (task: Task) => void;
  onCreate: (date: string) => void;
  onMove: (task: Task, date: string) => void;
  onPaste: (task: Task, date: string) => void;
  onToggleStatus: (task: Task) => void;
  busy: boolean;
}

export function TaskCalendar({
  month,
  tasks,
  onPrevMonth,
  onNextMonth,
  onToday,
  onOpen,
  onCreate,
  onMove,
  onPaste,
  onToggleStatus,
  busy,
}: TaskCalendarProps) {
  const today = currentTodayKey();
  const monthKey = `${month.getFullYear()}-${pad2(month.getMonth() + 1)}`;
  const cells = monthCells(monthKey);
  const now = new Date();
  const [selected, setSelected] = useState(today);
  const [dayPop, setDayPop] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [dragCopy, setDragCopy] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const hasCancelled = tasks.some((task) => task.status === 'cancelled');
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

  useEffect(() => {
    if (!dayPop) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('.ws-day-pop') ||
        target.closest('.ws-daynum') ||
        target.closest('.ws-cal-more')
      ) {
        return;
      }
      setDayPop(null);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [dayPop]);

  useSignalKeyHandler(dayPop !== null, (event) => {
    if (event.key !== 'Escape') return false;
    setDayPop(null);
    return true;
  });

  const timeText = (task: Task) => taskTimeLabel(task.dueAt, task.dueHasTime) || 'Без времени';

  const dragProps = (key: string | null, inMonth: boolean) => ({
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      if (!key || !inMonth) return;
      event.preventDefault();
      const copy = event.altKey || event.ctrlKey || event.metaKey;
      event.dataTransfer.dropEffect = copy ? 'copy' : 'move';
      setDragOver(key);
      setDragCopy(copy);
    },
    onDragLeave: (event: DragEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setDragOver((current) => (current === key ? null : current));
    },
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      if (!key || !inMonth) return;
      event.preventDefault();
      setDragOver(null);
      const taskId =
        event.dataTransfer.getData('text/task-id') ||
        event.dataTransfer.getData('text/plain') ||
        draggingId;
      const task = tasks.find((item) => item.id === taskId);
      setDraggingId(null);
      if (!task) return;
      if (event.altKey || event.ctrlKey || event.metaKey) {
        onPaste(task, key);
      } else {
        onMove(task, key);
      }
    },
  });

  const agendaRow = (task: Task) => {
    const done = task.status === 'done';
    const tone = signalTaskTone(task, now);
    const attachments = task.attachmentCount ?? task.images.length;
    const badge = done ? (
      <span className="ws-badge done">Выполнена</span>
    ) : tone === 'overdue' ? (
      <span className="ws-badge overdue">Просрочена</span>
    ) : null;
    return (
      <div
        key={task.id}
        className={`ws-agenda-row tone-${tone} ${done ? 'done' : ''}`}
        data-task-id={task.id}
      >
        <button
          type="button"
          className={`ws-check ${done ? 'on' : ''}`}
          aria-label={done ? 'Вернуть задачу в работу' : 'Завершить задачу'}
          aria-pressed={done}
          disabled={busy}
          onClick={() => onToggleStatus(task)}
        >
          {done ? <SignalIcon name="check" size={12} /> : null}
        </button>
        <button type="button" className="ws-agenda-main" onClick={() => onOpen(task)}>
          <span className="ws-agenda-title">{task.title}</span>
          <span className="ws-agenda-meta">
            <SignalIcon name="clock" size={11} /> {timeText(task)}
            {attachments ? (
              <>
                {' · '}
                <SignalIcon name="paperclip" size={11} /> {attachments}
              </>
            ) : null}
            {badge}
          </span>
        </button>
      </div>
    );
  };

  const renderCell = (cell: (typeof cells)[number], index: number) => {
    const col = index % 7;
    if (cell.out) {
      return (
        <div key={`${cell.iso}-out`} className="ws-cal-day out" data-col={col}>
          <div className="ws-cal-daynum">
            <span className="ws-daynum">{cell.day}</span>
          </div>
        </div>
      );
    }
    const dayTasks = byDate.get(cell.iso) ?? [];
    const shown = dayTasks.slice(0, 3);
    const more = dayTasks.length - shown.length;
    const popOpen = dayPop === cell.iso;
    const doneCount = dayTasks.filter((task) => task.status === 'done').length;
    return (
      <div
        key={cell.iso}
        data-date={cell.iso}
        data-value={cell.iso}
        data-ws-inmonth="1"
        data-col={col}
        className={`ws-cal-day ${cell.iso === today ? 'today' : ''} ${
          cell.iso === selected || popOpen ? 'selected' : ''
        } ${dragOver === cell.iso ? 'drag-over' : ''} ${
          dragOver === cell.iso && dragCopy ? 'drag-copy' : ''
        }`}
        {...dragProps(cell.iso, true)}
      >
        <div className="ws-cal-daynum">
          <button
            type="button"
            className="ws-daynum"
            aria-haspopup="dialog"
            aria-expanded={popOpen}
            aria-label={`Задачи на ${cell.iso}: ${dayTasks.length}`}
            title="Показать все задачи дня"
            onClick={() => {
              setSelected(cell.iso);
              setDayPop((current) => (current === cell.iso ? null : cell.iso));
            }}
          >
            {cell.day}
          </button>
          <button
            type="button"
            className="ws-cal-add"
            aria-label={`Создать задачу на ${cell.iso}`}
            title={`Создать задачу на ${cell.iso}`}
            onClick={(event) => {
              event.stopPropagation();
              setSelected(cell.iso);
              onCreate(cell.iso);
            }}
          >
            <SignalIcon name="plus" size={12} />
          </button>
        </div>
        <div className="ws-cal-chips">
          {shown.map((task) => {
            const time = timeText(task);
            const done = task.status === 'done';
            const tone = signalTaskTone(task, now);
            return (
              <div
                key={task.id}
                draggable
                data-task-id={task.id}
                data-task-status={task.status}
                data-task-tone={tone}
                title={`${task.title}${time !== 'Без времени' ? ` · ${time}` : ''} · Ctrl/Alt + перетаскивание — копия`}
                className={`ws-cal-task tone-${tone} ${draggingId === task.id ? 'dragging' : ''}`}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/task-id', task.id);
                  event.dataTransfer.setData('text/plain', task.id);
                  event.dataTransfer.effectAllowed = 'copyMove';
                  setDraggingId(task.id);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOver(null);
                  setDragCopy(false);
                }}
              >
                <button
                  type="button"
                  className="ws-cal-task-main"
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelected(cell.iso);
                    onOpen(task);
                  }}
                >
                  <span className="ws-cal-task-title">{task.title}</span>
                  <span className="ws-cal-task-time">
                    <SignalIcon name="clock" size={10} />
                    {time}
                  </span>
                </button>
                <button
                  type="button"
                  className="ws-cal-check"
                  aria-label={done ? 'Вернуть задачу в работу' : 'Завершить задачу'}
                  title={done ? 'Вернуть в работу' : 'Завершить'}
                  aria-pressed={done}
                  disabled={busy}
                  data-task-complete
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggleStatus(task);
                  }}
                >
                  {done ? <SignalIcon name="check" size={11} /> : null}
                </button>
              </div>
            );
          })}
          {more > 0 ? (
            <button
              type="button"
              className="ws-cal-more"
              aria-haspopup="dialog"
              aria-expanded={popOpen}
              onClick={() => {
                setSelected(cell.iso);
                setDayPop(cell.iso);
              }}
            >
              +{more} ещё
            </button>
          ) : null}
        </div>
        {popOpen ? (
          <div
            className="ws-day-pop"
            role="dialog"
            aria-label={`Задачи на ${fmtDayMonth(cell.iso)}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="ws-day-pop-head">
              <div>
                <b>{fmtDayMonth(cell.iso)}</b>
                <span>
                  {doneCount} из {dayTasks.length} задач выполнено
                </span>
              </div>
              <button
                type="button"
                className="ws-icon-btn ws-day-pop-x"
                aria-label="Закрыть список задач дня"
                title="Закрыть"
                onClick={() => setDayPop(null)}
              >
                <SignalIcon name="close" size={15} />
              </button>
            </div>
            <div className="ws-day-pop-list">
              {dayTasks.length ? (
                dayTasks.map(agendaRow)
              ) : (
                <div className="ws-day-pop-empty">
                  <SignalIcon name="calendar" size={16} />
                  <span>На этот день задач нет.</span>
                </div>
              )}
            </div>
            <button
              type="button"
              className="ws-btn soft sm ws-day-pop-add"
              onClick={() => {
                setDayPop(null);
                onCreate(cell.iso);
              }}
            >
              <SignalIcon name="plus" size={13} />
              <span>Добавить задачу</span>
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const goToday = () => {
    setSelected(today);
    setDayPop(null);
    if (onToday) onToday();
  };

  return (
    <div className="ws-cal-card">
      <div className="ws-cal-top">
        <div className="ws-cal-nav">
          <button
            type="button"
            className="ws-icon-btn"
            aria-label="Предыдущий месяц"
            title="Предыдущий месяц"
            onClick={() => {
              setDayPop(null);
              onPrevMonth();
            }}
          >
            <SignalIcon name="chevronLeft" size={16} />
          </button>
          <div className="ws-cal-month">
            {`${month.toLocaleDateString('ru-RU', { month: 'long' }).replace(/^./, (c) => c.toUpperCase())} ${month.getFullYear()}`}
          </div>
          <button
            type="button"
            className="ws-icon-btn"
            aria-label="Следующий месяц"
            title="Следующий месяц"
            onClick={() => {
              setDayPop(null);
              onNextMonth();
            }}
          >
            <SignalIcon name="chevronRight" size={16} />
          </button>
          <button type="button" className="ws-btn ghost sm" onClick={goToday}>
            Сегодня
          </button>
        </div>
        <div className="ws-legend" aria-label="Легенда статусов">
          <span className="ws-legend-item">
            <i className="dot open" />
            Активные
          </span>
          <span className="ws-legend-item">
            <i className="dot done" />
            Выполненные
          </span>
          <span className="ws-legend-item">
            <i className="dot overdue" />
            Просроченные
          </span>
          {hasCancelled ? (
            <span className="ws-legend-item">
              <i className="dot cancelled" />
              Отменённые
            </span>
          ) : null}
        </div>
      </div>
      <div className="ws-cal-week">
        {WEEKDAYS_SHORT.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="ws-cal-grid">{cells.map((cell, index) => renderCell(cell, index))}</div>
    </div>
  );
}
