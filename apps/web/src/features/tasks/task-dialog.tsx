import { AttachmentsPanel } from '@/components/ui/attachments-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import {
  CalendarIcon,
  CheckIcon,
  ClipboardIcon,
  PencilIcon,
  TrashIcon,
  UndoIcon,
} from '@/components/ui/icons';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { TimeField } from '@/components/ui/time-field';
import {
  addTaskImage,
  createTask,
  fetchTask,
  removeTaskImage,
  saveDataUrlToFiles,
  updateTask,
} from '@/lib/api';
import {
  MAX_TASK_ATTACHMENTS,
  MAX_TASK_ATTACHMENT_BYTES,
  decodedBase64Bytes,
  isImageMime,
  mimeTypeForFile,
  readDataUrl,
} from '@/lib/attachments';
import { toRussianError } from '@/lib/error-messages';
import { useStudioDesign } from '@/lib/design';
import { formatDate } from '@/lib/format';
import { compressTaskImage } from '@/lib/image';
import { formatTaskDue, localDateKey } from '@/lib/tasks';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { useRuntimeSettings } from '../settings/use-settings';
import { useLineSnapScroll } from '@/lib/use-line-snap-scroll';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { Task, TaskCreateRequest, TaskImage, TaskStatus } from '@nexter/contracts';

const priorityLabels: Record<number, string> = {
  0: 'Низкий',
  1: 'Обычный',
  2: 'Высокий',
  3: 'Критичный',
};

const statusLabels: Record<TaskStatus, string> = {
  open: 'Открыта',
  done: 'Выполнена',
  cancelled: 'Отменена',
};

const statusTones: Record<TaskStatus, 'neutral' | 'success' | 'info'> = {
  open: 'info',
  done: 'success',
  cancelled: 'neutral',
};

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type Mode = 'view' | 'edit';

function dueDate(value: string | null): string {
  return value ? localDateKey(new Date(value)) : '';
}

function dueClock(value: string | null, hasTime: boolean): string {
  if (!value || !hasTime) return '';
  const date = new Date(value);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function toIsoDate(
  value: string,
  time: string,
  hasTime: boolean,
  defaultTime = '12:00',
): string | null {
  return value
    ? new Date(`${value}T${hasTime && time ? time : defaultTime}:00`).toISOString()
    : null;
}

function dueLabel(value: string, time: string, hasTime: boolean, defaultTime = '12:00'): string {
  if (!value) return 'Без срока';
  return formatTaskDue(
    new Date(`${value}T${hasTime && time ? time : defaultTime}:00`).toISOString(),
    hasTime && Boolean(time),
  );
}

export function TaskDialog({
  task,
  duplicateFrom,
  initialDue,
  startInEdit = false,
  startWithDelete = false,
  onClose,
  onSaved,
  onDeleted,
}: {
  task: Task | null;
  duplicateFrom?: Task;
  initialDue?: string;
  startInEdit?: boolean;
  startWithDelete?: boolean;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const runtime = useRuntimeSettings();
  const duplicate = !task && Boolean(duplicateFrom);
  const source = task ?? duplicateFrom ?? null;
  const duplicatedDueAt = duplicateFrom?.dueAt
    ? new Date(new Date(duplicateFrom.dueAt).getTime() + 86_400_000).toISOString()
    : null;
  const sourceDueAt = task?.dueAt ?? duplicatedDueAt;
  const [mode, setMode] = useState<Mode>(task && !startInEdit ? 'view' : 'edit');
  const studio = useStudioDesign();
  const [title, setTitle] = useState(source?.title ?? '');
  const [description, setDescription] = useState(source?.description ?? '');
  const [priority, setPriority] = useState(String(source?.priority ?? 1));
  const [due, setDue] = useState(dueDate(sourceDueAt) || initialDue || '');
  const [dueHasTime, setDueHasTime] = useState(Boolean(source?.dueHasTime));
  const [dueTimeValue, setDueTimeValue] = useState(
    dueClock(sourceDueAt, Boolean(source?.dueHasTime)),
  );
  const [status, setStatus] = useState<TaskStatus>(duplicate ? 'open' : (source?.status ?? 'open'));
  const [completedAt, setCompletedAt] = useState<string | null>(
    duplicate ? null : (source?.completedAt ?? null),
  );
  const [createdAt, setCreatedAt] = useState<string | null>(task?.createdAt ?? null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(task?.updatedAt ?? null);
  const [images, setImages] = useState<TaskImage[]>(task?.images ?? []);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [savedFileIds, setSavedFileIds] = useState<Set<string>>(new Set());
  const [fileSaveError, setFileSaveError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(startWithDelete && Boolean(task));

  const taskIdRef = useRef<string | null>(task?.id ?? null);
  const savedSignatureRef = useRef<string | null>(
    task
      ? JSON.stringify({
          title: task.title,
          description: task.description,
          priority: task.priority,
          dueAt: task.dueAt,
          dueHasTime: task.dueHasTime,
        })
      : null,
  );
  const draftRef = useRef({
    title,
    description,
    priority,
    due,
    dueTime: dueTimeValue,
    dueHasTime,
  });
  draftRef.current = {
    title,
    description,
    priority,
    due,
    dueTime: dueTimeValue,
    dueHasTime,
  };

  function basePayload(draft: typeof draftRef.current): {
    title: string;
    description: string | null;
    priority: number;
    dueAt: string | null;
    dueHasTime: boolean;
  } {
    return {
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      priority: Number.parseInt(draft.priority, 10) || 0,
      dueAt: toIsoDate(draft.due, draft.dueTime, draft.dueHasTime, runtime.taskDefaultDueTime),
      dueHasTime: Boolean(draft.due && draft.dueHasTime),
    };
  }

  async function runSave(): Promise<boolean> {
    const draft = draftRef.current;
    const trimmed = draft.title.trim();

    if (!trimmed) {
      if (taskIdRef.current) {
        setError('Название задачи не может быть пустым.');
        setSaveState('error');
        return false;
      }
      return true;
    }

    if (images.length > MAX_TASK_ATTACHMENTS) {
      setError(`Не больше ${MAX_TASK_ATTACHMENTS} файлов на задачу.`);
      setSaveState('error');
      return false;
    }

    const payload = basePayload(draft);
    const signature = JSON.stringify(payload);

    if (signature === savedSignatureRef.current) {
      setSaveState('saved');
      return true;
    }

    setSaveState('saving');
    setError(null);

    try {
      const saved = taskIdRef.current
        ? await updateTask(taskIdRef.current, payload)
        : await createTask(payload satisfies TaskCreateRequest);

      taskIdRef.current = saved.id;
      savedSignatureRef.current = signature;
      setStatus(saved.status);
      setCompletedAt(saved.completedAt);
      setCreatedAt(saved.createdAt);
      setUpdatedAt(saved.updatedAt);
      setSaveState('saved');
      onSaved();
      return true;
    } catch (err) {
      setSaveState('error');
      setError(toRussianError(err, 'Не удалось сохранить задачу'));
      return false;
    }
  }

  const saveChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const saveNowRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const descriptionViewRef = useRef<HTMLDivElement>(null);
  useLineSnapScroll(descriptionRef, mode === 'edit');
  useLineSnapScroll(descriptionViewRef, mode === 'view');

  function enqueue<T>(action: () => Promise<T>): Promise<T> {
    const next = saveChainRef.current.then(action, action);
    saveChainRef.current = next.catch(() => undefined);
    return next;
  }

  function saveNow(): Promise<boolean> {
    return enqueue(runSave);
  }

  saveNowRef.current = saveNow;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (mode === 'edit' && (taskIdRef.current || draftRef.current.title.trim())) {
        void saveNowRef.current();
      }
    }, runtime.autosaveIntervalSeconds * 1000);

    return () => window.clearInterval(timer);
  }, [mode, runtime.autosaveIntervalSeconds]);

  useEffect(() => {
    const id = task?.id;
    if (!id) return;
    if ((task.attachmentCount ?? task.images.length) <= task.images.length) return;

    let cancelled = false;
    void fetchTask(id)
      .then((detail) => {
        if (!cancelled) setImages(detail.images);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [task?.id, task?.attachmentCount, task?.images.length]);

  function startEditing(event: MouseEvent<HTMLElement>): void {
    if (event.type === 'mousedown' && event.detail !== 2) return;
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    setMode('edit');
    window.requestAnimationFrame(() => window.getSelection()?.removeAllRanges());
  }

  async function attemptClose(): Promise<void> {
    if (mode === 'view') {
      onClose();
      return;
    }

    if (!draftRef.current.title.trim() && taskIdRef.current) {
      setError('Название задачи не может быть пустым.');
      setSaveState('error');
      return;
    }

    const saved = await saveNow();
    if (saved) onClose();
  }

  async function toggleStatus(): Promise<void> {
    const saved = await saveNow();
    if (!saved || !taskIdRef.current) return;

    const next = status === 'done' ? 'open' : 'done';
    try {
      const updated = await updateTask(taskIdRef.current, { status: next, applyToSeries: false });
      setStatus(updated.status);
      setCompletedAt(updated.completedAt);
      setUpdatedAt(updated.updatedAt);
      setError(null);
      onSaved();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось изменить задачу'));
    }
  }

  async function confirmArchive(): Promise<void> {
    if (!taskIdRef.current) return;
    setDeleting(true);
    setError(null);
    try {
      await updateTask(taskIdRef.current, { archived: true });
      onDeleted();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось удалить задачу'));
      setDeleting(false);
    }
  }

  async function handleFiles(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return;

    if (!draftRef.current.title.trim()) {
      setError('Сначала укажите название задачи.');
      return;
    }

    if (images.length + files.length > MAX_TASK_ATTACHMENTS) {
      setError(`Не больше ${MAX_TASK_ATTACHMENTS} файлов на задачу.`);
      return;
    }

    setUploading(true);
    setError(null);

    try {
      for (const file of Array.from(files)) {
        const mimeType = mimeTypeForFile(file);
        if (!mimeType) {
          throw new Error(`Формат файла ${file.name} не поддерживается.`);
        }

        let prepared: { name: string; mimeType: string; dataUrl: string; sizeBytes: number };
        if (isImageMime(mimeType)) {
          const image = await compressTaskImage(file);
          prepared = { ...image, mimeType: image.mimeType };
        } else {
          if (file.size > MAX_TASK_ATTACHMENT_BYTES) {
            throw new Error(`Файл ${file.name} больше 1,5 МБ.`);
          }
          const dataUrl = await readDataUrl(file);
          prepared = {
            name: file.name,
            mimeType,
            dataUrl,
            sizeBytes: decodedBase64Bytes(dataUrl),
          };
        }

        if (prepared.sizeBytes > MAX_TASK_ATTACHMENT_BYTES) {
          throw new Error(`Файл ${prepared.name} больше 1,5 МБ.`);
        }

        const saved = await saveNow();
        if (!saved || !taskIdRef.current) return;

        const image = await addTaskImage(taskIdRef.current, {
          name: prepared.name,
          mimeType: prepared.mimeType as TaskImage['mimeType'],
          dataUrl: prepared.dataUrl,
        });
        setImages((current) => [...current, image]);
        onSaved();
      }
    } catch (err) {
      setError(
        toRussianError(err, err instanceof Error ? err.message : 'Не удалось добавить файл'),
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleRemoveImage(image: TaskImage): Promise<void> {
    if (!taskIdRef.current) {
      setImages((current) => current.filter((item) => item.id !== image.id));
      return;
    }

    setError(null);

    try {
      await removeTaskImage(taskIdRef.current, image.id);
      setImages((current) => current.filter((item) => item.id !== image.id));
      onSaved();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось удалить файл'));
    }
  }

  async function handleSaveToFiles(image: TaskImage): Promise<void> {
    setSavingFileId(image.id);
    setFileSaveError(null);
    try {
      await saveDataUrlToFiles({
        name: image.name,
        mimeType: image.mimeType,
        dataUrl: image.dataUrl,
        sourceKind: 'task',
        sourceId: taskIdRef.current ?? task?.id ?? null,
      });
      setSavedFileIds((current) => new Set(current).add(image.id));
    } catch (err) {
      setFileSaveError(toRussianError(err, 'Не удалось сохранить в Файлы'));
    } finally {
      setSavingFileId(null);
    }
  }

  const persisted = Boolean(taskIdRef.current);
  const overdue =
    status === 'open' &&
    (dueTimeValue
      ? Boolean(due) && new Date(`${due}T${dueTimeValue}:00`).getTime() < Date.now()
      : Boolean(due) && due < localDateKey(new Date()));

  return (
    <>
      <Drawer
        open
        onClose={() => void attemptClose()}
        title={mode === 'edit' ? (persisted ? 'Изменить задачу' : 'Новая задача') : 'Задача'}
        titleIcon={
          <TitleSaveIcon state={saveState}>
            {mode === 'edit' ? <PencilIcon /> : <ClipboardIcon />}
          </TitleSaveIcon>
        }
        titleAccessory={
          <InfoHint
            text={
              mode === 'view'
                ? `Создана ${formatDate(createdAt)} · обновлена ${formatDate(updatedAt)}`
                : `Изменения сохраняются автоматически каждые ${runtime.autosaveIntervalSeconds} секунд и при закрытии.`
            }
          />
        }
        titleClassName="text-xl"
        size="lg"
        bodyClassName="flex min-h-0 flex-col overflow-hidden p-0"
        footerClassName="p-4"
        hideScrollbar
        hideCloseButton
        inert={confirmDelete}
        headerActions={
          persisted ? (
            <>
              <Button
                variant="ghost"
                className="h-9 w-9 p-0"
                aria-label={status === 'done' ? 'Вернуть задачу в работу' : 'Завершить задачу'}
                title={status === 'done' ? 'В работу' : 'Завершить'}
                onClick={() => void toggleStatus()}
              >
                {status === 'done' ? (
                  <UndoIcon className="h-5 w-5" />
                ) : (
                  <CheckIcon className="h-5 w-5" />
                )}
              </Button>
              <Button
                variant="ghost"
                className="h-9 w-9 p-0 text-zinc-500 hover:text-red-700"
                aria-label="Удалить задачу"
                title="Удалить"
                onClick={() => setConfirmDelete(true)}
              >
                <TrashIcon className="h-5 w-5" />
              </Button>
            </>
          ) : null
        }
        footer={
          <div className="w-full">
            <AttachmentsPanel
              items={images}
              editable={mode === 'edit'}
              adding={uploading}
              emptyText="Прикреплённых файлов нет"
              onFiles={(files) => void handleFiles(files)}
              onRemove={(image) => void handleRemoveImage(image)}
              onSaveToFiles={handleSaveToFiles}
              savingToFilesId={savingFileId}
              savedToFilesIds={savedFileIds}
              saveToFilesError={fileSaveError}
            />
          </div>
        }
      >
        <div className="flex min-h-0 flex-1 flex-col [&_input]:text-[15px] [&_select]:text-[15px] [&_textarea]:text-[15px]">
          {mode === 'view' ? (
            <>
              <div
                className="shrink-0 space-y-4 px-6 pb-4 pt-6"
                onMouseDown={startEditing}
                onDoubleClick={startEditing}
                title="Двойной клик — редактировать"
              >
                <div>
                  <h2 className="cursor-text text-2xl font-semibold tracking-tight text-zinc-900">
                    {title || 'Без названия'}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge tone={statusTones[status]}>{statusLabels[status]}</Badge>
                    <Badge tone={Number(priority) >= 2 ? 'warning' : 'neutral'}>
                      {priorityLabels[Number(priority)] ?? 'Обычный'}
                    </Badge>
                    {overdue ? <Badge tone="danger">Просрочена</Badge> : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-600">
                  <div className="flex items-center gap-2">
                    <CalendarIcon />
                    <span>
                      {dueLabel(due, dueTimeValue, dueHasTime, runtime.taskDefaultDueTime)}
                    </span>
                  </div>
                  {completedAt ? <div>Выполнена {formatDate(completedAt)}</div> : null}
                </div>
              </div>

              <div
                ref={descriptionViewRef}
                className="drawer-scroll-hidden min-h-0 flex-1 cursor-text overflow-y-auto px-6 pb-10 pt-4 text-[15px] leading-relaxed"
                onMouseDown={startEditing}
                onDoubleClick={startEditing}
                title="Двойной клик — редактировать"
              >
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-700">
                  {description || 'Описание не заполнено.'}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="shrink-0 space-y-5 px-6 pt-6">
                <label className="block text-sm text-zinc-600">
                  Название
                  <Input
                    className="mt-1"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Проверить позицию BASED"
                  />
                </label>

                <div className="space-y-3">
                  <div>
                    <div className="text-sm text-zinc-600">Приоритет</div>
                    <div
                      role="radiogroup"
                      aria-label="Приоритет"
                      className={`mt-1 grid grid-cols-2 gap-1 p-1 sm:grid-cols-4 ${
                        studio
                          ? 'rounded-full bg-[#f6f4fb]'
                          : 'rounded-xl border border-zinc-200 bg-zinc-50'
                      }`}
                    >
                      {Object.entries(priorityLabels).map(([value, label]) => {
                        const active = priority === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setPriority(value)}
                            className={`py-1.5 text-xs font-medium transition ${
                              studio ? 'rounded-full px-2' : 'rounded-lg px-2'
                            } ${
                              active
                                ? studio
                                  ? 'bg-white text-[#6d4aff] shadow-sm'
                                  : 'bg-white text-zinc-900 shadow-sm'
                                : studio
                                  ? 'text-[#8a8a93] hover:text-[#2f3440]'
                                  : 'text-zinc-500 hover:text-zinc-900'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-[190px] flex-1">
                      <DatePicker value={due} onChange={setDue} />
                    </div>
                    <div className="shrink-0">
                      <TimeField
                        value={dueTimeValue}
                        onChange={(value) => {
                          setDueTimeValue(value);
                          setDueHasTime(Boolean(value));
                        }}
                        disabled={!due}
                        ariaLabel="Время задачи"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex min-h-0 flex-1 flex-col px-6 pb-5 pt-4">
                <Textarea
                  ref={descriptionRef}
                  aria-label="Описание"
                  className="drawer-scroll-hidden min-h-0 w-full max-w-none flex-1 resize-none overflow-y-auto border-0 bg-transparent px-3 pb-8 leading-relaxed shadow-none focus:border-0 focus:ring-0"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Детали, ссылки, следующий шаг"
                />
              </div>
            </>
          )}

          {error ? (
            <div className="shrink-0 px-6 pb-5">
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            </div>
          ) : null}
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmDelete}
        title="Удалить задачу?"
        description="Задача не удалится безвозвратно: она переместится в архив, откуда её можно вернуть."
        confirmAriaLabel="Подтвердить удаление задачи"
        cancelAriaLabel="Отменить удаление задачи"
        busy={deleting}
        error={error}
        onConfirm={() => void confirmArchive()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
