import { AttachmentsPanel } from '@/components/ui/attachments-panel';
import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { CheckIcon, ClipboardIcon, PencilIcon, TrashIcon, UndoIcon } from '@/components/ui/icons';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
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
import { compressTaskImage } from '@/lib/image';
import { localDateKey } from '@/lib/tasks';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { useRuntimeSettings } from '../settings/use-settings';
import { NoteEditor } from '../notes/note-markdown';
import { useEffect, useRef, useState } from 'react';
import type { Task, TaskCreateRequest, TaskImage, TaskStatus } from '@nexter/contracts';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
function dueDate(value: string | null): string {
  return value ? localDateKey(new Date(value)) : '';
}

function dueClock(value: string | null, hasTime: boolean): string {
  if (!value || !hasTime) return '';
  const date = new Date(value);
  // The task time picker offers minutes in 10-minute steps.
  const minutes = Math.floor(date.getMinutes() / 10) * 10;
  return `${String(date.getHours()).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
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

export function TaskDialog({
  task,
  duplicateFrom,
  initialDue,
  onClose,
  onSaved,
  onDeleted,
}: {
  task: Task | null;
  duplicateFrom?: Task;
  initialDue?: string;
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
  const studio = useStudioDesign();
  const [title, setTitle] = useState(source?.title ?? '');
  const [description, setDescription] = useState(source?.description ?? '');
  const [due, setDue] = useState(dueDate(sourceDueAt) || initialDue || '');
  const [dueHasTime, setDueHasTime] = useState(Boolean(source?.dueHasTime));
  const [dueTimeValue, setDueTimeValue] = useState(
    dueClock(sourceDueAt, Boolean(source?.dueHasTime)),
  );
  const [status, setStatus] = useState<TaskStatus>(duplicate ? 'open' : (source?.status ?? 'open'));
  const [images, setImages] = useState<TaskImage[]>(task?.images ?? []);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [savedFileIds, setSavedFileIds] = useState<Set<string>>(new Set());
  const [fileSaveError, setFileSaveError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const taskIdRef = useRef<string | null>(task?.id ?? null);
  const savedSignatureRef = useRef<string | null>(
    task
      ? JSON.stringify({
          title: task.title,
          description: task.description,
          dueAt: task.dueAt,
          dueHasTime: task.dueHasTime,
        })
      : null,
  );
  const draftRef = useRef({
    title,
    description,
    due,
    dueTime: dueTimeValue,
    dueHasTime,
  });
  draftRef.current = {
    title,
    description,
    due,
    dueTime: dueTimeValue,
    dueHasTime,
  };

  function basePayload(draft: typeof draftRef.current): {
    title: string;
    description: string | null;
    dueAt: string | null;
    dueHasTime: boolean;
  } {
    return {
      title: draft.title.trim(),
      description: draft.description.trim() || null,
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
      if (taskIdRef.current || draftRef.current.title.trim()) {
        void saveNowRef.current();
      }
    }, runtime.autosaveIntervalSeconds * 1000);

    return () => window.clearInterval(timer);
  }, [runtime.autosaveIntervalSeconds]);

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

  async function attemptClose(): Promise<void> {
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

    const uploadStartedAt = Date.now();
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
      const remaining = 1500 - (Date.now() - uploadStartedAt);
      if (remaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      }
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
  const todayDate = localDateKey(new Date());
  const tomorrowDate = localDateKey(new Date(Date.now() + 86_400_000));

  function changeDue(next: string): void {
    setDue(next);
    if (!next) {
      setDueTimeValue('');
      setDueHasTime(false);
    }
  }

  function quickDateClass(active: boolean): string {
    if (active)
      return `ui2-quick-date h-7 rounded-full px-2 text-[11px] font-medium ${studio ? 'bg-[#6c4cf1] text-white' : 'bg-emerald-700 text-white'}`;
    return `ui2-quick-date h-7 rounded-full px-2 text-[11px] font-medium ${
      studio
        ? 'bg-white text-[#5b21b6] hover:bg-[#f1edff]'
        : 'bg-white text-zinc-600 hover:bg-zinc-100'
    }`;
  }

  return (
    <>
      <Drawer
        open
        onClose={() => void attemptClose()}
        title={persisted ? 'Изменить задачу' : 'Новая задача'}
        titleIcon={
          <TitleSaveIcon state={saveState}>
            {persisted ? <PencilIcon /> : <ClipboardIcon />}
          </TitleSaveIcon>
        }
        titleAccessory={
          <InfoHint
            text={`Изменения сохраняются автоматически каждые ${runtime.autosaveIntervalSeconds} секунд и при закрытии.`}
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
              editable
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
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 px-6 pb-2 pt-5">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Название задачи"
              aria-label="Название"
              className="ui2-borderless-input border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight shadow-none focus:border-0 focus:ring-0"
            />
          </div>

          <div className="shrink-0 px-6 pt-2">
            <div
              className={`ui2-date-card rounded-2xl border p-2 ${
                studio ? 'border-[#eceaf3] bg-[#fbfaff]' : 'border-zinc-200 bg-zinc-50/70'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <DatePicker compact value={due} onChange={changeDue} />
                <TimeField
                  value={dueTimeValue}
                  onChange={(value) => {
                    setDueTimeValue(value);
                    setDueHasTime(Boolean(value));
                  }}
                  disabled={!due}
                  ariaLabel="Время задачи"
                />
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={due === todayDate}
                    onClick={() => changeDue(todayDate)}
                    className={quickDateClass(due === todayDate)}
                  >
                    Сегодня
                  </button>
                  <button
                    type="button"
                    aria-pressed={due === tomorrowDate}
                    onClick={() => changeDue(tomorrowDate)}
                    className={quickDateClass(due === tomorrowDate)}
                  >
                    Завтра
                  </button>
                  {due ? (
                    <button
                      type="button"
                      aria-label="Убрать дату"
                      title="Убрать дату"
                      onClick={() => changeDue('')}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-base text-zinc-400 transition hover:bg-white hover:text-zinc-700"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col px-6 pb-5 pt-3">
            <NoteEditor
              value={description}
              onChange={setDescription}
              ariaLabel="Описание"
              placeholder="Детали, ссылки, следующий шаг"
            />
          </div>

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
