import { formatTaskDue, isTaskOverdue } from '@/lib/tasks';
import type { Task } from '@nexter/contracts';
import { SignalIcon } from '../workspace/signal-icons';
import { stampLabel } from '../workspace/signal-utils';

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
  const attachments = task.attachmentCount ?? task.images.length;
  const tone = done
    ? 'done'
    : task.status === 'cancelled'
      ? 'cancelled'
      : overdue
        ? 'overdue'
        : 'open';
  const badgeLabel = done
    ? 'Выполнена'
    : task.status === 'cancelled'
      ? 'Отменена'
      : overdue
        ? 'Просрочена'
        : 'Открыта';
  const dueText = task.dueAt ? `${formatTaskDue(task.dueAt, task.dueHasTime)}` : 'Без срока';
  return (
    <div
      data-task-id={task.id}
      data-task-status={task.status}
      data-task-overdue={overdue ? 'true' : undefined}
      className={`ws-task-row ${done ? 'done' : ''} tone-${tone}`}
    >
      {onToggleStatus ? (
        <button
          type="button"
          onClick={onToggleStatus}
          disabled={busy}
          className={`ws-check ${done ? 'on' : ''}`}
          aria-label={done ? 'Вернуть задачу в работу' : 'Завершить задачу'}
          title={done ? 'Вернуть в работу' : 'Завершить'}
        >
          {done ? <SignalIcon name="check" size={12} /> : null}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onOpen}
        className="ws-task-row-main"
        aria-label={`Открыть задачу ${task.title}`}
      >
        <span className="ws-task-row-line">
          <span className="ws-task-row-title">{task.title}</span>
          <span className={`ws-badge ${tone}`}>{badgeLabel}</span>
        </span>
        <span className="ws-task-row-meta">
          <SignalIcon name="clock" size={11} />
          {dueText}
          {attachments > 0 ? (
            <>
              <span className="sep">·</span>
              <SignalIcon name="paperclip" size={11} />
              {attachments}
            </>
          ) : null}
          <span className="sep">·</span>
          {stampLabel(task.updatedAt)}
        </span>
      </button>
      {onDelete ? (
        <button
          type="button"
          className="ws-icon-btn danger ws-task-row-del"
          aria-label="Удалить задачу"
          title="Удалить"
          onClick={onDelete}
          disabled={busy}
        >
          <SignalIcon name="trash" size={15} />
        </button>
      ) : null}
    </div>
  );
}
