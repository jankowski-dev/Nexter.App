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
  TASK_ATTACHMENT_ACCEPT,
  decodedBase64Bytes,
  isImageMime,
  mimeTypeForFile,
  readDataUrl,
} from '@/lib/attachments';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { compressTaskImage } from '@/lib/image';
import { localDateKey } from '@/lib/tasks';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { useRuntimeSettings } from '../settings/use-settings';
import { NoteEditor } from '../notes/note-markdown';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Task, TaskCreateRequest, TaskImage, TaskStatus } from '@nexter/contracts';
import { zip } from 'fflate';
import { SignalIcon } from '../workspace/signal-icons';
import {
  SignalConfirm,
  SignalImageViewer,
  useSignalKeyHandler,
} from '../workspace/signal-overlays';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useLineSnapScroll } from '@/lib/use-line-snap-scroll';
import {
  addDays,
  dataUrlToBytes,
  fmtDateDots,
  fmtBytes,
  holdMs,
  monthCells,
  pad2,
  shiftMonth,
  todayKey,
  triggerDownload,
  WEEKDAYS_SHORT,
} from '../workspace/signal-utils';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type DownloadStage = 'idle' | 'archiving' | 'linking' | 'downloading';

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

function zipEntries(entries: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => {
      if (error) reject(error);
      else resolve(data);
    });
  });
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
  const signal = useSignalDesign();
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
  const [pop, setPop] = useState<'date' | 'time' | null>(null);
  const [dateViewMonth, setDateViewMonth] = useState((due || todayKey()).slice(0, 7));
  const [expandedAtt, setExpandedAtt] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [attDragOver, setAttDragOver] = useState(false);
  const [downloadStage, setDownloadStage] = useState<DownloadStage>('idle');
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const dirtyRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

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
      dirtyRef.current = false;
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
      dirtyRef.current = false;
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
    if (!signal) return;
    if (!dirtyRef.current) return;
    if (!taskIdRef.current && !title.trim()) return;
    const timer = window.setTimeout(() => {
      if (dirtyRef.current) void saveNowRef.current();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [signal, title, description, due, dueTimeValue, dueHasTime]);

  useEffect(() => {
    if (!signal || saveState !== 'saved') return;
    const timer = window.setTimeout(() => {
      setSaveState((current) => (current === 'saved' ? 'idle' : current));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [signal, saveState]);

  useEffect(() => {
    if (!pop) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('.ws-picker-wrap')) return;
      setPop(null);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [pop]);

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

  useBodyScrollLock(signal);
  useLineSnapScroll(descRef, signal);
  useSignalKeyHandler(signal && !confirmDelete && viewerIndex === null, (event) => {
    if (event.key !== 'Escape') return false;
    if (pop) {
      setPop(null);
      return true;
    }
    void attemptClose();
    return true;
  });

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

  async function handleFiles(files: FileList | File[] | null): Promise<void> {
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
    setUploadProgress(8);
    setError(null);
    const tick = window.setInterval(() => {
      setUploadProgress((current) => Math.min(92, current + 11));
    }, 140);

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
      window.clearInterval(tick);
      setUploading(false);
      setUploadProgress(0);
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

  const signalImages = useMemo(
    () => images.filter((image) => isImageMime(image.mimeType)),
    [images],
  );
  const signalFiles = useMemo(
    () => images.filter((image) => !isImageMime(image.mimeType)),
    [images],
  );

  async function downloadSignalImages(): Promise<void> {
    if (signalImages.length === 0 || downloadStage !== 'idle') return;
    if (signalImages.length === 1) {
      triggerDownload(signalImages[0].name, signalImages[0].dataUrl);
      return;
    }
    setDownloadStage('archiving');
    const started = Date.now();
    try {
      const entries: Record<string, Uint8Array> = {};
      const used = new Set<string>();
      for (const image of signalImages) {
        let name = image.name;
        let suffix = 1;
        while (used.has(name)) {
          const dot = image.name.lastIndexOf('.');
          name =
            dot > 0
              ? `${image.name.slice(0, dot)}-${suffix}${image.name.slice(dot)}`
              : `${image.name}-${suffix}`;
          suffix += 1;
        }
        used.add(name);
        entries[name] = dataUrlToBytes(image.dataUrl);
      }
      const archive = await zipEntries(entries);
      await holdMs(started, 1000);
      setDownloadStage('linking');
      const linkingStarted = Date.now();
      await holdMs(linkingStarted, 1000);
      setDownloadStage('downloading');
      const downloadingStarted = Date.now();
      triggerDownload('photos.zip', new Blob([archive as BlobPart], { type: 'application/zip' }));
      await holdMs(downloadingStarted, 1000);
    } finally {
      setDownloadStage('idle');
    }
  }

  async function saveSignalImages(): Promise<void> {
    for (const image of signalImages) {
      if (savedFileIds.has(image.id)) continue;
      await handleSaveToFiles(image);
    }
  }

  const persisted = Boolean(taskIdRef.current);
  const todayDate = localDateKey(new Date());
  const tomorrowDate = localDateKey(new Date(Date.now() + 86_400_000));

  function markDirty(): void {
    dirtyRef.current = true;
  }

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

  if (signal) {
    const saveTx =
      saveState === 'saving' ? 'Сохраняю…' : saveState === 'saved' ? 'Сохранено' : 'Автосохранение';
    const saveIc =
      saveState === 'saving' ? (
        <span className="ws-spinner" />
      ) : (
        <SignalIcon name={saveState === 'saved' ? 'check' : 'pencil'} size={13} />
      );
    const done = status === 'done';
    const atts = images;
    const capacity = 4;
    const visibleImages = expandedAtt ? signalImages : signalImages.slice(0, capacity);
    const hidden = signalImages.length - visibleImages.length;
    const allImagesSaved =
      signalImages.length > 0 && signalImages.every((image) => savedFileIds.has(image.id));
    const popMonth = dateViewMonth;
    const dateCells = monthCells(popMonth);
    const [hh = '', mm = ''] = (dueTimeValue || '').split(':');
    const hours = Array.from({ length: 24 }, (_, index) => pad2(index));
    const minutes = ['00', '10', '20', '30', '40', '50'];
    const dateText = due ? fmtDateDots(due) : 'Дата';
    const timeText = dueTimeValue || 'Время';
    const downloadLabel =
      downloadStage === 'archiving'
        ? 'Архивирую…'
        : downloadStage === 'linking'
          ? 'Создаю ссылку…'
          : downloadStage === 'downloading'
            ? 'Скачиваю…'
            : 'Скачать оригинал';

    const setTime = (next: string) => {
      setDueTimeValue(next);
      setDueHasTime(Boolean(next));
      markDirty();
    };

    return (
      <>
        {createPortal(
          <div className="ws-layer ws-task-layer">
            <div
              className="ws-scrim"
              onClick={() => {
                if (!uploading) void attemptClose();
              }}
            />
            <aside
              ref={rootRef}
              className="ws-drawer ws-task-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wsTaskDrawerLabel"
              tabIndex={-1}
            >
              <header className="ws-drawer-head ws-task-head">
                <div className="ws-drawer-eyebrow">
                  <span className="eyebrow" id="wsTaskDrawerLabel">
                    Задача
                  </span>
                  <span className={`ws-save ${saveState}`} data-ws-save-state={saveState}>
                    <span className="ws-save-ic">{saveIc}</span>
                    <span className="ws-save-tx">{saveTx}</span>
                  </span>
                </div>
                <div className="ws-drawer-head-actions">
                  {persisted ? (
                    <button
                      type="button"
                      className={`ws-icon-btn ws-task-status-btn ${done ? 'done' : ''}`}
                      aria-label={done ? 'Вернуть задачу в работу' : 'Завершить задачу'}
                      title={done ? 'Вернуть в работу' : 'Завершить'}
                      aria-pressed={done}
                      onClick={() => void toggleStatus()}
                    >
                      <SignalIcon name={done ? 'undo' : 'check'} size={17} />
                    </button>
                  ) : null}
                  {persisted ? (
                    <button
                      type="button"
                      className="ws-icon-btn danger"
                      aria-label="Удалить задачу"
                      title="Удалить"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <SignalIcon name="trash" size={16} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ws-icon-btn ws-drawer-x"
                    aria-label="Закрыть"
                    title="Закрыть"
                    onClick={() => void attemptClose()}
                  >
                    <SignalIcon name="close" size={17} />
                  </button>
                </div>
              </header>
              <div className="ws-drawer-body ws-scroll-region">
                <div className="ws-task-title-wrap">
                  <input
                    className="ws-task-title-input"
                    type="text"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      if (error && event.target.value.trim()) setError(null);
                      markDirty();
                    }}
                    placeholder="Название задачи"
                    aria-label="Название задачи"
                    autoComplete="off"
                    maxLength={200}
                    autoFocus={!persisted}
                  />
                </div>
                <div className="ws-when-card">
                  <div className="ws-when-row">
                    <div className="ws-picker-wrap">
                      <button
                        type="button"
                        className={`ws-chip-btn ${due ? '' : 'empty'}`}
                        aria-haspopup="dialog"
                        aria-expanded={pop === 'date'}
                        aria-label={`Срок: ${due ? dateText : 'не задан'}`}
                        title="Дата задачи"
                        onClick={() => {
                          if (pop === 'date') {
                            setPop(null);
                          } else {
                            setDateViewMonth((due || todayKey()).slice(0, 7));
                            setPop('date');
                          }
                        }}
                      >
                        <SignalIcon name="calendar" size={14} />
                        <span>{dateText}</span>
                      </button>
                      {pop === 'date' ? (
                        <div className="ws-pop ws-pop-date" role="dialog" aria-label="Календарь">
                          <div className="ws-pop-head">
                            <button
                              type="button"
                              className="ws-icon-btn sm"
                              aria-label="Предыдущий месяц"
                              title="Предыдущий месяц"
                              onClick={() => setDateViewMonth((m) => shiftMonth(m, -1))}
                            >
                              <SignalIcon name="chevronLeft" size={14} />
                            </button>
                            <b>
                              {`${new Date(Number(popMonth.slice(0, 4)), Number(popMonth.slice(5, 7)) - 1, 1).toLocaleDateString('ru-RU', { month: 'long' }).replace(/^./, (c) => c.toUpperCase())} ${popMonth.slice(0, 4)}`}
                            </b>
                            <button
                              type="button"
                              className="ws-icon-btn sm"
                              aria-label="Следующий месяц"
                              title="Следующий месяц"
                              onClick={() => setDateViewMonth((m) => shiftMonth(m, 1))}
                            >
                              <SignalIcon name="chevronRight" size={14} />
                            </button>
                          </div>
                          <div className="ws-pop-week">
                            {WEEKDAYS_SHORT.map((day) => (
                              <span key={day}>{day}</span>
                            ))}
                          </div>
                          <div className="ws-pop-grid">
                            {dateCells.map((cell) =>
                              cell.out ? (
                                <span key={`${cell.iso}-out`} className="ws-pop-out" />
                              ) : (
                                <button
                                  key={cell.iso}
                                  type="button"
                                  className={`ws-pop-day ${cell.iso === due ? 'sel' : ''} ${
                                    cell.iso === todayDate ? 'today' : ''
                                  }`}
                                  aria-label={cell.iso}
                                  aria-pressed={cell.iso === due}
                                  onClick={() => {
                                    changeDue(cell.iso);
                                    setPop(null);
                                    markDirty();
                                  }}
                                >
                                  {cell.day}
                                </button>
                              ),
                            )}
                          </div>
                          <div className="ws-pop-foot">
                            <button
                              type="button"
                              className="ws-link-btn"
                              onClick={() => {
                                changeDue(todayDate);
                                setPop(null);
                                markDirty();
                              }}
                            >
                              Сегодня
                            </button>
                            <button
                              type="button"
                              className="ws-link-btn muted"
                              disabled={!due}
                              onClick={() => {
                                changeDue('');
                                setPop(null);
                                markDirty();
                              }}
                            >
                              Очистить
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                    <div className="ws-picker-wrap">
                      <button
                        type="button"
                        className={`ws-chip-btn ${dueTimeValue ? '' : 'empty'}`}
                        aria-haspopup="dialog"
                        aria-expanded={pop === 'time'}
                        aria-label={`Время задачи: ${dueTimeValue || 'не задано'}`}
                        title="Время задачи"
                        disabled={!due}
                        onClick={() => setPop((current) => (current === 'time' ? null : 'time'))}
                      >
                        <SignalIcon name="clock" size={14} />
                        <span>{timeText}</span>
                      </button>
                      {pop === 'time' && due ? (
                        <div
                          className="ws-pop ws-pop-time"
                          role="dialog"
                          aria-label="Выбор времени"
                        >
                          <div className="ws-pop-time-title">Время</div>
                          <div className="ws-pop-time-row">
                            <select
                              aria-label="Время задачи: часы"
                              value={dueTimeValue ? hh : ''}
                              onChange={(event) => {
                                const nextH = event.target.value;
                                const nextM = dueTimeValue ? mm : '';
                                if (!nextH && !nextM) setTime('');
                                else setTime(`${nextH || '00'}:${nextM || '00'}`);
                              }}
                            >
                              <option value="">--</option>
                              {hours.map((hour) => (
                                <option key={hour} value={hour}>
                                  {hour}
                                </option>
                              ))}
                            </select>
                            <span>:</span>
                            <select
                              aria-label="Время задачи: минуты"
                              value={dueTimeValue ? mm : ''}
                              onChange={(event) => {
                                const nextM = event.target.value;
                                const nextH = dueTimeValue ? hh : '';
                                if (!nextH && !nextM) setTime('');
                                else setTime(`${nextH || '00'}:${nextM || '00'}`);
                              }}
                            >
                              <option value="">--</option>
                              {minutes.map((minute) => (
                                <option key={minute} value={minute}>
                                  {minute}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="ws-pop-presets">
                            {['09:00', '12:00', '18:00'].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                className={dueTimeValue === preset ? 'active' : ''}
                                onClick={() => {
                                  setTime(preset);
                                  setPop(null);
                                }}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="ws-pop-none"
                            onClick={() => {
                              setTime('');
                              setPop(null);
                            }}
                          >
                            Без времени
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="ws-when-quick">
                      <button
                        type="button"
                        className={`ws-quick-chip ${due === todayDate ? 'active' : ''}`}
                        aria-pressed={due === todayDate}
                        onClick={() => {
                          changeDue(todayDate);
                          markDirty();
                        }}
                      >
                        Сегодня
                      </button>
                      <button
                        type="button"
                        className={`ws-quick-chip ${due === tomorrowDate ? 'active' : ''}`}
                        aria-pressed={due === tomorrowDate}
                        onClick={() => {
                          changeDue(addDays(todayDate, 1));
                          markDirty();
                        }}
                      >
                        Завтра
                      </button>
                      {due ? (
                        <button
                          type="button"
                          className="ws-quick-x"
                          aria-label="Убрать дату"
                          title="Убрать дату"
                          onClick={() => {
                            changeDue('');
                            markDirty();
                          }}
                        >
                          <SignalIcon name="close" size={13} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="ws-task-desc-wrap">
                  <textarea
                    ref={descRef}
                    className="ws-task-desc"
                    rows={6}
                    value={description}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      markDirty();
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== 'Tab' || event.shiftKey) return;
                      event.preventDefault();
                      const textarea = event.currentTarget;
                      const start = textarea.selectionStart;
                      const end = textarea.selectionEnd;
                      const next = `${description.slice(0, start)}	${description.slice(end)}`;
                      setDescription(next);
                      markDirty();
                      window.requestAnimationFrame(() => {
                        textarea.selectionStart = start + 1;
                        textarea.selectionEnd = start + 1;
                      });
                    }}
                    placeholder="Детали, ссылки, следующий шаг"
                    aria-label="Описание"
                  />
                </div>
                <p
                  className={`ws-inline-error ws-task-error ${error ? '' : 'ws-hidden'}`}
                  role="alert"
                >
                  {error ?? ''}
                </p>

                <section className="ws-attach">
                  <div className="ws-attach-head">
                    <div className="ws-attach-title">
                      <SignalIcon name="paperclip" size={15} />
                      <b>Вложения</b>
                      <span className="ws-attach-count">
                        {atts.length} / {MAX_TASK_ATTACHMENTS}
                      </span>
                    </div>
                    <div className="ws-attach-hint">
                      До 5 файлов · документы до 1,5 МБ · изображения PNG, JPG, WebP
                    </div>
                  </div>
                  <div
                    className={`ws-drop ${attDragOver ? 'over' : ''}`}
                    onDragOver={(event) => {
                      if (!event.dataTransfer.types.includes('Files')) return;
                      event.preventDefault();
                      setAttDragOver(true);
                    }}
                    onDragLeave={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                      setAttDragOver(false);
                    }}
                    onDrop={(event) => {
                      if (!event.dataTransfer.files?.length) return;
                      event.preventDefault();
                      setAttDragOver(false);
                      void handleFiles(event.dataTransfer.files);
                    }}
                  >
                    <button
                      type="button"
                      className="ws-drop-btn"
                      disabled={uploading || atts.length >= MAX_TASK_ATTACHMENTS}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <span className="ws-drop-ic">
                        <SignalIcon name="upload" size={18} />
                      </span>
                      <span className="ws-drop-tx">
                        <b>Добавить файлы</b>
                        <small>
                          {uploading
                            ? 'Загрузка…'
                            : 'Нажмите или перетащите сюда · PNG, JPG, PDF, DOC, XLS, ZIP'}
                        </small>
                      </span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="ws-hidden-input"
                      multiple
                      accept={TASK_ATTACHMENT_ACCEPT}
                      aria-label="Загрузить файлы"
                      tabIndex={-1}
                      onChange={(event) => {
                        const selected = Array.from(event.target.files ?? []);
                        void handleFiles(selected);
                        event.target.value = '';
                      }}
                    />
                  </div>
                  {uploading ? (
                    <div
                      className="ws-progress"
                      role="progressbar"
                      aria-label="Загрузка файлов"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={uploadProgress}
                    >
                      <i style={{ width: `${uploadProgress}%` }} />
                    </div>
                  ) : null}
                  {signalImages.length ? (
                    <div className={`ws-thumbs ${expandedAtt ? 'expanded' : ''}`}>
                      {visibleImages.map((image) => (
                        <div key={image.id} className="ws-thumb">
                          <button
                            type="button"
                            className="ws-thumb-img"
                            aria-label={`Открыть ${image.name}`}
                            onClick={() => {
                              const index = signalImages.findIndex((item) => item.id === image.id);
                              if (index >= 0) setViewerIndex(index);
                            }}
                          >
                            <img src={image.dataUrl} alt={image.name} />
                          </button>
                          <button
                            type="button"
                            className="ws-thumb-x"
                            aria-label={`Удалить ${image.name}`}
                            title="Удалить"
                            disabled={uploading}
                            onClick={() => void handleRemoveImage(image)}
                          >
                            <SignalIcon name="close" size={11} />
                          </button>
                        </div>
                      ))}
                      {hidden > 0 ? (
                        <button
                          type="button"
                          className="ws-thumb-more"
                          onClick={() => setExpandedAtt(true)}
                        >
                          <b>+{hidden}</b>
                          <span>файла</span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {signalImages.length ? (
                    <div className="ws-attach-actions">
                      <button
                        type="button"
                        className="ws-btn sm"
                        disabled={uploading || downloadStage !== 'idle'}
                        onClick={() => void downloadSignalImages()}
                      >
                        <SignalIcon name="download" size={14} />
                        <span>{downloadLabel}</span>
                      </button>
                      <button
                        type="button"
                        className="ws-btn sm"
                        disabled={uploading || allImagesSaved || savingFileId !== null}
                        onClick={() => void saveSignalImages()}
                      >
                        <SignalIcon name={allImagesSaved ? 'check' : 'folderDown'} size={14} />
                        <span>{allImagesSaved ? 'Сохранено' : 'Сохранить в Файлы'}</span>
                      </button>
                      {expandedAtt && signalImages.length > capacity ? (
                        <button
                          type="button"
                          className="ws-btn ghost sm"
                          onClick={() => setExpandedAtt(false)}
                        >
                          Свернуть
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {signalFiles.length ? (
                    <div className="ws-att-files">
                      {signalFiles.map((file) => {
                        const saved = savedFileIds.has(file.id);
                        return (
                          <div key={file.id} className="ws-att-file" data-att-id={file.id}>
                            <span className="ws-att-file-ic">
                              <SignalIcon name="file" size={16} />
                            </span>
                            <span className="ws-att-file-main">
                              <b title={file.name}>{file.name}</b>
                              <small>{fmtBytes(file.sizeBytes)}</small>
                            </span>
                            <span className="ws-att-file-actions">
                              <button
                                type="button"
                                className="ws-icon-btn"
                                aria-label={`Скачать ${file.name}`}
                                title="Скачать оригинал"
                                onClick={() => triggerDownload(file.name, file.dataUrl)}
                              >
                                <SignalIcon name="download" size={15} />
                              </button>
                              <button
                                type="button"
                                className={`ws-icon-btn ${saved ? 'saved' : ''}`}
                                aria-label={saved ? 'Сохранено в Файлы' : 'Сохранить в Файлы'}
                                title={saved ? 'Сохранено' : 'Сохранить в Файлы'}
                                disabled={saved || uploading || savingFileId === file.id}
                                onClick={() => void handleSaveToFiles(file)}
                              >
                                <SignalIcon name={saved ? 'check' : 'folderDown'} size={15} />
                              </button>
                              <button
                                type="button"
                                className="ws-icon-btn danger"
                                aria-label={`Удалить ${file.name}`}
                                title="Удалить"
                                disabled={uploading}
                                onClick={() => void handleRemoveImage(file)}
                              >
                                <SignalIcon name="close" size={14} />
                              </button>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                  {!uploading && atts.length === 0 ? (
                    <div className="ws-attach-empty">
                      <SignalIcon name="paperclip" size={14} /> Прикреплённых файлов нет
                    </div>
                  ) : null}
                  {fileSaveError ? (
                    <p className="ws-inline-error" role="alert">
                      {fileSaveError}
                    </p>
                  ) : null}
                </section>
              </div>
              <footer className="ws-drawer-foot">
                <span className="ws-foot-hint">
                  <SignalIcon name="info" size={13} /> Автосохранение при вводе и при закрытии
                </span>
                <button
                  type="button"
                  className="ws-btn primary"
                  onClick={() => void attemptClose()}
                >
                  {persisted ? 'Готово' : 'Сохранить'}
                </button>
              </footer>
            </aside>
          </div>,
          document.body,
        )}

        <SignalConfirm
          open={confirmDelete}
          title="Удалить задачу?"
          description="Задача будет удалена без возможности восстановления."
          confirmLabel="Удалить"
          cancelLabel="Отмена"
          confirmAriaLabel="Подтвердить удаление задачи"
          cancelAriaLabel="Отменить удаление задачи"
          busy={deleting}
          error={error}
          onConfirm={() => void confirmArchive()}
          onCancel={() => setConfirmDelete(false)}
        />

        {viewerIndex !== null && signalImages.length > 0 ? (
          <SignalImageViewer
            images={signalImages.map((image) => ({
              id: image.id,
              name: image.name,
              dataUrl: image.dataUrl,
            }))}
            index={viewerIndex}
            onChange={setViewerIndex}
            onClose={() => setViewerIndex(null)}
          />
        ) : null}
      </>
    );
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
              onChange={(event) => {
                setTitle(event.target.value);
                markDirty();
              }}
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
                <DatePicker
                  compact
                  value={due}
                  onChange={(next) => {
                    changeDue(next);
                    markDirty();
                  }}
                />
                <TimeField
                  value={dueTimeValue}
                  onChange={(value) => {
                    setDueTimeValue(value);
                    setDueHasTime(Boolean(value));
                    markDirty();
                  }}
                  disabled={!due}
                  ariaLabel="Время задачи"
                />
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={due === todayDate}
                    onClick={() => {
                      changeDue(todayDate);
                      markDirty();
                    }}
                    className={quickDateClass(due === todayDate)}
                  >
                    Сегодня
                  </button>
                  <button
                    type="button"
                    aria-pressed={due === tomorrowDate}
                    onClick={() => {
                      changeDue(tomorrowDate);
                      markDirty();
                    }}
                    className={quickDateClass(due === tomorrowDate)}
                  >
                    Завтра
                  </button>
                  {due ? (
                    <button
                      type="button"
                      aria-label="Убрать дату"
                      title="Убрать дату"
                      onClick={() => {
                        changeDue('');
                        markDirty();
                      }}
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
              onChange={(value) => {
                setDescription(value);
                markDirty();
              }}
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
