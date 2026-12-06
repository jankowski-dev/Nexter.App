import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  CalendarIcon,
  CheckIcon,
  ClipboardIcon,
  PaperclipIcon,
  TrashIcon,
  UndoIcon,
} from '@/components/ui/icons';
import { formatTaskDue, isTaskOverdue } from '@/lib/tasks';
import { useStudioDesign } from '@/lib/design';
import type { Task, TaskStatus } from '@nexter/contracts';

export const taskStatusLabels: Record<TaskStatus, string> = {
  open: 'Открыта',
  done: 'Выполнена',
  cancelled: 'Отменена',
};

export const taskStatusTones: Record<TaskStatus, 'neutral' | 'success' | 'info'> = {
  open: 'info',
  done: 'success',
  cancelled: 'neutral',
};

export const taskPriorityLabels: Record<number, string> = {
  0: 'Низкий',
  1: 'Обычный',
  2: 'Высокий',
  3: 'Критичный',
};

export function TaskCompactRow({
  task,
  now,
  onOpen,
  onToggleStatus,
  onDelete,
  busy = false,
}: {
  task: Task;
  now: Date;
  onOpen?: () => void;
  onToggleStatus?: () => void;
  onDelete?: () => void;
  busy?: boolean;
}) {
  const overdue = isTaskOverdue(task, now);
  const done = task.status === 'done';
  const studio = useStudioDesign();

  return (
    <Card
      data-task-id={task.id}
      className={`flex h-full items-center justify-between gap-2.5 overflow-hidden px-2.5 py-1.5 transition-colors ${
        studio ? 'hover:border-[#d8d2ff]' : 'hover:border-emerald-300'
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-label={`Открыть задачу ${task.title}`}
      >
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center ${
            studio ? 'rounded-xl' : 'rounded-lg'
          } ${
            done
              ? 'bg-emerald-50 text-emerald-700'
              : overdue
                ? 'bg-rose-50 text-rose-600'
                : studio
                  ? 'bg-[#f1edff] text-[#6d4aff]'
                  : 'bg-sky-50 text-sky-700'
          }`}
        >
          <ClipboardIcon />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-nowrap items-center gap-2">
            <span
              className={`truncate text-sm font-semibold ${
                done ? 'text-zinc-500' : 'text-zinc-900'
              }`}
            >
              {task.title}
            </span>
            <Badge tone={taskStatusTones[task.status]} className="shrink-0">
              {taskStatusLabels[task.status]}
            </Badge>
            {overdue ? (
              <Badge tone="danger" className="shrink-0">
                Просрочена
              </Badge>
            ) : null}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] leading-4 text-zinc-500">
            <span className="flex items-center gap-1">
              <CalendarIcon className="h-3.5 w-3.5" />
              {formatTaskDue(task.dueAt, task.dueHasTime)}
            </span>
            <span>{taskPriorityLabels[task.priority] ?? 'Обычный'}</span>
            {(task.attachmentCount ?? task.images.length) > 0 ? (
              <span className="flex items-center gap-1">
                <PaperclipIcon />
                {task.attachmentCount ?? task.images.length}
              </span>
            ) : null}
          </span>
        </span>
      </button>

      {onToggleStatus || onDelete ? (
        <div className="flex shrink-0 items-center gap-1">
          {onToggleStatus ? (
            <Button
              variant="ghost"
              className={`h-8 w-8 p-0 ${
                done ? 'text-zinc-500' : studio ? 'text-[#6d4aff]' : 'text-emerald-700'
              }`}
              aria-label={done ? 'Вернуть в работу' : 'Завершить задачу'}
              title={done ? 'Вернуть в работу' : 'Завершить'}
              onClick={onToggleStatus}
              disabled={busy}
            >
              {done ? <UndoIcon /> : <CheckIcon />}
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              variant="ghost"
              className="h-8 w-8 p-0 text-zinc-500 hover:text-red-700"
              aria-label="Удалить задачу"
              title="Удалить"
              onClick={onDelete}
              disabled={busy}
            >
              <TrashIcon />
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
