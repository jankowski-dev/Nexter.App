import { AttachmentsPanel, type AttachmentItem } from '@/components/ui/attachments-panel';
import { NavIcon } from '@/components/nav-icon';
import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { BookmarkIcon, NotebookIcon, PencilIcon, TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import {
  addNoteImage,
  createNote,
  fetchNote,
  improveNoteText,
  removeNoteImage,
  saveDataUrlToFiles,
  updateNote,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDate } from '@/lib/format';
import { compressTaskImage } from '@/lib/image';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { useRuntimeSettings } from '../settings/use-settings';
import { useLineSnapScroll } from '@/lib/use-line-snap-scroll';
import type { Note, NoteAudio, NoteImage } from '@nexter/contracts';
import { NoteImageViewer } from './note-image-viewer';
import { NoteEditor, NoteMarkdown } from './note-markdown';

const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ATTACHMENT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.rar',
  'application/x-rar-compressed',
  'application/zip',
  'application/x-zip-compressed',
]);
const EXTENSION_MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  rar: 'application/vnd.rar',
  zip: 'application/zip',
};
function isImageAttachment(mimeType: string): boolean {
  return IMAGE_MIME_TYPES.has(mimeType);
}

function mimeTypeForFile(file: File): string {
  if (file.type && ATTACHMENT_MIME_TYPES.has(file.type)) return file.type;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME_TYPES[extension] ?? '';
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

function payloadFrom(note: { title: string; body: string; pinned: boolean }): {
  title: string;
  body: string;
  pinned: boolean;
} {
  return {
    title: note.title.trim(),
    body: note.body,
    pinned: note.pinned,
  };
}

export function NoteDrawer({
  note,
  startInEdit = false,
  startWithDelete = false,
  onClose,
  onSaved,
  onDeleted,
  onImagesChanged,
}: {
  note: Note | null;
  startInEdit?: boolean;
  startWithDelete?: boolean;
  onClose: () => void;
  onSaved: (note: Note) => void;
  onDeleted: () => void;
  onImagesChanged?: () => void;
}) {
  const runtime = useRuntimeSettings();
  const [mode, setMode] = useState<'view' | 'edit'>(note && !startInEdit ? 'view' : 'edit');
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [images, setImages] = useState<NoteImage[]>(note?.images ?? []);
  const [audio, setAudio] = useState<NoteAudio[]>(note?.audio ?? []);
  const attachments = useQuery({
    queryKey: ['note-attachments', note?.id],
    queryFn: () => fetchNote(note!.id),
    enabled: Boolean(note?.id && note.attachmentCount > note.images.length),
  });
  const viewerImages = images.filter((image) => isImageAttachment(image.mimeType));
  const [createdAt, setCreatedAt] = useState<string | null>(note?.createdAt ?? null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(note?.updatedAt ?? null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(startWithDelete && Boolean(note));
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [savedFileIds, setSavedFileIds] = useState<Set<string>>(new Set());
  const [fileSaveError, setFileSaveError] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [improving, setImproving] = useState(false);
  const [improvedOriginal, setImprovedOriginal] = useState<string | null>(null);

  useEffect(() => {
    if (attachments.data) {
      setImages(attachments.data.images);
      setAudio(attachments.data.audio);
    }
  }, [attachments.data]);

  useEffect(() => {
    setImprovedOriginal(null);
    setImproving(false);
  }, [note?.id]);

  const noteIdRef = useRef<string | null>(note?.id ?? null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  useLineSnapScroll(bodyScrollRef, mode === 'view');
  const savedSignatureRef = useRef<string | null>(
    note
      ? JSON.stringify({
          title: note.title,
          body: note.body,
          pinned: note.pinned,
        })
      : null,
  );
  const draftRef = useRef({ title, body, pinned });
  draftRef.current = { title, body, pinned };

  async function runSave(): Promise<boolean> {
    const draft = draftRef.current;
    const payload = payloadFrom(draft);

    if (!payload.title) {
      if (noteIdRef.current) {
        setError('Название заметки не может быть пустым.');
        setSaveState('error');
        return false;
      }
      return true;
    }

    const signature = JSON.stringify(payload);
    if (signature === savedSignatureRef.current) {
      setSaveState('saved');
      return true;
    }

    setSaveState('saving');
    setError(null);

    try {
      const saved = noteIdRef.current
        ? await updateNote(noteIdRef.current, payload)
        : await createNote(payload);
      noteIdRef.current = saved.id;
      savedSignatureRef.current = signature;
      setCreatedAt(saved.createdAt);
      setUpdatedAt(saved.updatedAt);
      setSaveState('saved');
      onSaved(saved);
      return true;
    } catch (err) {
      setSaveState('error');
      setError(toRussianError(err, 'Не удалось сохранить заметку'));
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
      if (mode === 'edit') void saveNowRef.current();
    }, runtime.autosaveIntervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [mode, runtime.autosaveIntervalSeconds]);

  async function improveBody(): Promise<void> {
    const current = draftRef.current.body;
    if (!current.trim() || improving) return;
    setImproving(true);
    setError(null);
    try {
      const result = await improveNoteText(current);
      setImprovedOriginal((previous) => previous ?? current);
      setBody(result.text);
    } catch (err) {
      setError(toRussianError(err, 'Не удалось улучшить текст'));
    } finally {
      setImproving(false);
    }
  }

  function revertImproved(): void {
    if (improvedOriginal === null) return;
    setBody(improvedOriginal);
    setImprovedOriginal(null);
  }

  function startEditing(event: MouseEvent<HTMLElement>): void {
    if (mode !== 'view') return;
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

    if (!draftRef.current.title.trim() && noteIdRef.current) {
      setError('Название заметки не может быть пустым. Верните заголовок или удалите заметку.');
      setSaveState('error');
      return;
    }

    const saved = await saveNow();
    if (saved) onClose();
  }

  async function handleFiles(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return;
    if (!draftRef.current.title.trim()) {
      setError('Сначала укажите заголовок заметки.');
      return;
    }
    if (images.length + files.length > 5) {
      setError('Не больше 5 вложений на заметку.');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      for (const file of Array.from(files)) {
        const mimeType = mimeTypeForFile(file);
        if (!mimeType) {
          throw new Error(`Формат файла ${file.name} не поддерживается`);
        }
        if (!isImageAttachment(mimeType) && file.size > 1_500_000) {
          throw new Error('Файл должен быть не больше 1,5 МБ');
        }

        const prepared = isImageAttachment(mimeType)
          ? await compressTaskImage(file)
          : {
              name: file.name,
              mimeType: mimeType as NoteImage['mimeType'],
              dataUrl: await readDataUrl(file),
            };
        const saved = await saveNow();
        if (!saved || !noteIdRef.current) return;
        const image = await addNoteImage(noteIdRef.current, {
          name: prepared.name,
          mimeType: prepared.mimeType,
          dataUrl: prepared.dataUrl,
        });
        setImages((current) => [...current, image]);
        onImagesChanged?.();
      }
    } catch (err) {
      setError(
        toRussianError(err, err instanceof Error ? err.message : 'Не удалось добавить вложение'),
      );
    } finally {
      setUploading(false);
    }
  }

  async function removeImage(image: NoteImage): Promise<void> {
    if (!noteIdRef.current) {
      setImages((current) => current.filter((item) => item.id !== image.id));
      return;
    }
    setError(null);
    try {
      await removeNoteImage(noteIdRef.current, image.id);
      setImages((current) => current.filter((item) => item.id !== image.id));
      onImagesChanged?.();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось удалить фото'));
    }
  }

  async function handleSaveToFiles(item: AttachmentItem): Promise<void> {
    setSavingFileId(item.id);
    setFileSaveError(null);
    try {
      await saveDataUrlToFiles({
        name: item.name,
        mimeType: item.mimeType,
        dataUrl: item.dataUrl,
        sourceKind: 'note',
        sourceId: noteIdRef.current ?? note?.id ?? null,
      });
      setSavedFileIds((current) => new Set(current).add(item.id));
    } catch (err) {
      setFileSaveError(toRussianError(err, 'Не удалось сохранить в Файлы'));
    } finally {
      setSavingFileId(null);
    }
  }

  async function togglePinned(): Promise<void> {
    const next = !pinned;
    setPinned(next);
    if (!noteIdRef.current) return;
    try {
      const saved = await updateNote(noteIdRef.current, { pinned: next });
      onSaved(saved);
      setError(null);
    } catch (err) {
      setPinned(!next);
      setError(toRussianError(err, 'Не удалось изменить закрепление'));
    }
  }

  async function confirmArchive(): Promise<void> {
    if (!noteIdRef.current) return;
    setDeleting(true);
    setError(null);
    try {
      await enqueue(() => updateNote(noteIdRef.current as string, { archived: true }));
      onDeleted();
      onClose();
    } catch (err) {
      setError(toRussianError(err, 'Не удалось удалить заметку'));
      setDeleting(false);
    }
  }

  return (
    <>
      <Drawer
        open
        onClose={() => void attemptClose()}
        title={mode === 'edit' ? 'Изменить заметку' : 'Заметка'}
        titleIcon={
          <TitleSaveIcon state={saveState}>
            {mode === 'edit' ? <PencilIcon /> : <NotebookIcon />}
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
        inert={confirmDelete}
        headerActions={
          <>
            {mode === 'edit' ? (
              <Button
                variant="ghost"
                className="h-8 w-8 p-0"
                onClick={() => void improveBody()}
                aria-label={improving ? 'Улучшаю текст' : 'Улучшить текст с помощью ИИ'}
                title={improving ? 'Улучшаю…' : 'Улучшить текст с помощью ИИ'}
                disabled={improving || !body.trim()}
              >
                {improving ? (
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-zinc-400 border-t-transparent" />
                ) : (
                  <NavIcon name="ai" className="h-4 w-4" />
                )}
              </Button>
            ) : null}
            {noteIdRef.current ? (
              <>
                <Button
                  variant="ghost"
                  className="h-8 w-8 p-0"
                  onClick={() => void togglePinned()}
                  aria-label={pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                  title={pinned ? 'Открепить' : 'Закрепить'}
                >
                  <BookmarkIcon filled={pinned} className="h-[18px] w-[18px]" />
                </Button>
                <Button
                  variant="ghost"
                  className="h-8 w-8 p-0 text-zinc-500 hover:text-red-700"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Удалить заметку"
                  title="Удалить"
                >
                  <TrashIcon />
                </Button>
              </>
            ) : null}
          </>
        }
        footer={
          <div className="w-full">
            <AttachmentsPanel
              items={images}
              audio={audio}
              editable={mode === 'edit'}
              adding={uploading}
              emptyText="Прикреплённых файлов нет"
              onFiles={(files) => void handleFiles(files)}
              onRemove={(image) => void removeImage(image)}
              onSaveToFiles={(image) => void handleSaveToFiles(image)}
              onSaveAudioToFiles={(item) => void handleSaveToFiles(item)}
              savingToFilesId={savingFileId}
              savedToFilesIds={savedFileIds}
              saveToFilesError={fileSaveError}
              onOpenImage={(image) => {
                const index = viewerImages.findIndex((item) => item.id === image.id);
                if (index >= 0) setViewerIndex(index);
              }}
            />
          </div>
        }
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className="shrink-0 px-6 pb-4 pt-6"
            onMouseDown={startEditing}
            onDoubleClick={startEditing}
            title={mode === 'view' ? 'Двойной клик — редактировать' : undefined}
          >
            {mode === 'edit' ? (
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Заголовок заметки"
                aria-label="Заголовок заметки"
                className="border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight shadow-none focus:border-0 focus:ring-0"
              />
            ) : (
              <h2 className="cursor-text text-2xl font-semibold tracking-tight text-zinc-900">
                {title || 'Без названия'}
              </h2>
            )}
          </div>

          {mode === 'view' ? (
            <div
              ref={bodyScrollRef}
              className="drawer-scroll-hidden min-h-0 flex-1 cursor-text overflow-y-auto px-6 pb-10 pt-4 text-[15px] leading-relaxed"
              onMouseDown={startEditing}
              onDoubleClick={startEditing}
              title="Двойной клик — редактировать"
            >
              <NoteMarkdown value={body} />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col px-6 pb-5 pt-4">
              <NoteEditor
                value={body}
                onChange={setBody}
                onRevert={revertImproved}
                canRevert={improvedOriginal !== null}
              />
            </div>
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
        title="Удалить заметку?"
        description="Заметка не удалится безвозвратно: она переместится в архив, откуда её можно вернуть."
        confirmAriaLabel="Подтвердить удаление"
        cancelAriaLabel="Отменить удаление"
        busy={deleting}
        error={error}
        onConfirm={() => void confirmArchive()}
        onCancel={() => setConfirmDelete(false)}
      />

      {viewerIndex !== null && viewerImages.length > 0 ? (
        <NoteImageViewer
          images={viewerImages}
          index={viewerIndex}
          onChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </>
  );
}
