import { AttachmentsPanel, type AttachmentItem } from '@/components/ui/attachments-panel';
import { NavIcon } from '@/components/nav-icon';
import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { BookmarkIcon, CheckIcon, NotebookIcon, TrashIcon } from '@/components/ui/icons';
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
import { compressTaskImage } from '@/lib/image';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { useRuntimeSettings } from '../settings/use-settings';
import type { Note, NoteAudio, NoteImage } from '@nexter/contracts';
import { NoteImageViewer } from './note-image-viewer';
import { NoteEditor } from './note-markdown';
import { useSignalDesign } from '@/lib/design';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useLineSnapScroll } from '@/lib/use-line-snap-scroll';
import { zip } from 'fflate';
import { SignalIcon } from '../workspace/signal-icons';
import {
  SignalConfirm,
  SignalImageViewer,
  useSignalKeyHandler,
} from '../workspace/signal-overlays';
import {
  dataUrlToBytes,
  fmtBytes,
  fmtDayShort,
  holdMs,
  plural,
  stampLabel,
  triggerDownload,
} from '../workspace/signal-utils';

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
const NOTE_ACCEPT =
  'image/png,image/jpeg,image/webp,application/pdf,text/plain,.doc,.docx,.xls,.xlsx,.rar,.zip';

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

function zipEntries(entries: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (error, data) => {
      if (error) reject(error);
      else resolve(data);
    });
  });
}

function wordsOf(value: string): number {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
}

function waveBars(seed: number): ReactNode[] {
  const bars: ReactNode[] = [];
  for (let i = 0; i < 38; i += 1) {
    const h = 6 + ((i * 7 + seed * 5) % 11) * 2;
    bars.push(<i key={i} style={{ height: `${h}px` }} />);
  }
  return bars;
}

function signalInline(text: string, keyPrefix: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*)|(\*[^*]+\*)|(`[^`]+`)|(\[[^\]]+\]\((?:https?:\/\/)[^)\s]+\))/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(pattern)) {
    const position = match.index ?? 0;
    if (position > last) nodes.push(text.slice(last, position));
    const token = match[0];
    if (token.startsWith('**')) {
      nodes.push(<strong key={`${keyPrefix}-b${index}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      nodes.push(<code key={`${keyPrefix}-c${index}`}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      nodes.push(
        link ? (
          <a
            key={`${keyPrefix}-l${index}`}
            href={link[2]}
            target="_blank"
            rel="noopener noreferrer"
          >
            {link[1]}
          </a>
        ) : (
          token
        ),
      );
    } else {
      nodes.push(<em key={`${keyPrefix}-i${index}`}>{token.slice(1, -1)}</em>);
    }
    last = position + token.length;
    index += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function SignalMarkdown({ value }: { value: string }) {
  if (!value.trim()) {
    return (
      <p className="ws-md-empty">
        Заметка пока пустая. Переключитесь в «Редактировать», чтобы начать писать.
      </p>
    );
  }
  const lines = value.split(/\r?\n/);
  const out: ReactNode[] = [];
  let quote: string[] = [];
  const flushQuote = (key: string) => {
    if (!quote.length) return;
    out.push(
      <blockquote key={key} className="ws-md-quote">
        {quote.map((line, index) => (
          <span key={index}>
            {index > 0 ? <br /> : null}
            {signalInline(line, `${key}-${index}`)}
          </span>
        ))}
      </blockquote>,
    );
    quote = [];
  };
  lines.forEach((line, index) => {
    if (/^>\s?/.test(line)) {
      quote.push(line.replace(/^>\s?/, ''));
      return;
    }
    flushQuote(`q-${index}`);
    if (!line.trim()) {
      out.push(<div key={`g-${index}`} className="ws-md-gap" />);
      return;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const Tag = (level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4') as 'h2' | 'h3' | 'h4';
      out.push(
        <Tag key={`h-${index}`} className={`ws-md-h ws-md-h${level}`}>
          {signalInline(heading[2], `h-${index}`)}
        </Tag>,
      );
      return;
    }
    const task = /^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    if (task) {
      const depth = Math.floor(task[1].length / 2);
      const done = task[2].toLowerCase() === 'x';
      out.push(
        <div
          key={`t-${index}`}
          className={`ws-md-li ws-md-task ${done ? 'done' : ''}`}
          style={{ paddingLeft: `${depth * 18}px` }}
        >
          <span className="ws-md-box">{done ? <SignalIcon name="check" size={11} /> : null}</span>
          <span>{signalInline(task[3], `t-${index}`)}</span>
        </div>,
      );
      return;
    }
    const ul = /^(\s*)[-*]\s+(.*)$/.exec(line);
    if (ul) {
      const depth = Math.floor(ul[1].length / 2);
      out.push(
        <div key={`u-${index}`} className="ws-md-li" style={{ paddingLeft: `${depth * 18}px` }}>
          <span className="ws-md-bullet">•</span>
          <span>{signalInline(ul[2], `u-${index}`)}</span>
        </div>,
      );
      return;
    }
    const ol = /^(\s*)(\d+)\.\s+(.*)$/.exec(line);
    if (ol) {
      const depth = Math.floor(ol[1].length / 2);
      out.push(
        <div
          key={`o-${index}`}
          className="ws-md-li ws-md-ol"
          style={{ paddingLeft: `${depth * 18}px` }}
        >
          <span className="ws-md-num">{ol[2]}.</span>
          <span>{signalInline(ol[3], `o-${index}`)}</span>
        </div>,
      );
      return;
    }
    out.push(
      <p key={`p-${index}`} className="ws-md-p">
        {signalInline(line, `p-${index}`)}
      </p>,
    );
  });
  flushQuote('q-end');
  return <>{out}</>;
}

type DownloadStage = 'idle' | 'archiving' | 'linking' | 'downloading';

export function NoteDrawer({
  note,
  onClose,
  onSaved,
  onDeleted,
  onImagesChanged,
}: {
  note: Note | null;
  onClose: () => void;
  onSaved: (note: Note) => void;
  onDeleted: () => void;
  onImagesChanged?: () => void;
}) {
  const runtime = useRuntimeSettings();
  const signal = useSignalDesign();
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [images, setImages] = useState<NoteImage[]>(note?.images ?? []);
  const [audio, setAudio] = useState<NoteAudio[]>(note?.audio ?? []);
  const [createdAt, setCreatedAt] = useState(note?.createdAt ?? '');
  const [updatedAt, setUpdatedAt] = useState(note?.updatedAt ?? '');
  const attachments = useQuery({
    queryKey: ['note-attachments', note?.id],
    queryFn: () => fetchNote(note!.id),
    enabled: Boolean(note?.id && note.attachmentCount > note.images.length),
  });
  const viewerImages = images.filter((image) => isImageAttachment(image.mimeType));
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [savedFileIds, setSavedFileIds] = useState<Set<string>>(new Set());
  const [fileSaveError, setFileSaveError] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [improving, setImproving] = useState(false);
  const [aiSaved, setAiSaved] = useState(false);
  const [mode, setMode] = useState<'read' | 'edit'>(note ? 'read' : 'edit');
  const [expandedThumbs, setExpandedThumbs] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [downloadStage, setDownloadStage] = useState<DownloadStage>('idle');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const paperScrollRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useLineSnapScroll(paperScrollRef, signal);
  useBodyScrollLock(signal);
  useSignalKeyHandler(signal && !confirmDelete && viewerIndex === null, (event) => {
    if (event.key !== 'Escape') return false;
    void attemptClose();
    return true;
  });

  useEffect(() => {
    if (attachments.data) {
      setImages(attachments.data.images);
      setAudio(attachments.data.audio);
    }
  }, [attachments.data]);

  useEffect(() => {
    setAiSaved(false);
    setImproving(false);
  }, [note?.id]);

  useEffect(() => {
    if (!signal || mode !== 'edit') return;
    const textarea = bodyRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(260, textarea.scrollHeight + 4)}px`;
  }, [signal, mode, body]);

  useEffect(() => {
    return () => {
      audioElRef.current?.pause();
    };
  }, []);

  const noteIdRef = useRef<string | null>(note?.id ?? null);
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
      dirtyRef.current = false;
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
      dirtyRef.current = false;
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
      void saveNowRef.current();
    }, runtime.autosaveIntervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [runtime.autosaveIntervalSeconds]);

  useEffect(() => {
    if (!signal || !dirtyRef.current) return;
    if (!title.trim() && !noteIdRef.current) return;
    const timer = window.setTimeout(() => {
      if (dirtyRef.current) void saveNowRef.current();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [signal, title, body, pinned]);

  useEffect(() => {
    if (!signal || saveState !== 'saved') return;
    const timer = window.setTimeout(() => {
      setSaveState((current) => (current === 'saved' ? 'idle' : current));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [signal, saveState]);

  function markDirty(): void {
    dirtyRef.current = true;
  }

  async function improveBody(): Promise<void> {
    const current = draftRef.current.body;
    if (!current.trim() || improving) return;
    setImproving(true);
    setAiSaved(false);
    setError(null);
    try {
      const result = await improveNoteText(current);
      setBody(result.text);
      markDirty();
      setAiSaved(true);
      window.setTimeout(() => setAiSaved(false), 2000);
    } catch (err) {
      setError(toRussianError(err, 'Не удалось улучшить текст'));
    } finally {
      setImproving(false);
    }
  }

  async function attemptClose(): Promise<void> {
    if (!draftRef.current.title.trim() && noteIdRef.current) {
      setError('Название заметки не может быть пустым. Верните заголовок или удалите заметку.');
      setSaveState('error');
      return;
    }

    const saved = await saveNow();
    if (saved) onClose();
  }

  async function handleFiles(files: FileList | File[] | null): Promise<void> {
    if (!files || files.length === 0) return;
    if (!draftRef.current.title.trim()) {
      setError('Сначала укажите заголовок заметки.');
      return;
    }
    if (images.length + files.length > 5) {
      setError('Не больше 5 вложений на заметку.');
      return;
    }

    const uploadStartedAt = Date.now();
    setUploading(true);
    setUploadProgress(8);
    setError(null);
    const tick = window.setInterval(() => {
      setUploadProgress((current) => Math.min(92, current + 13));
    }, 140);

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
      const remaining = 1500 - (Date.now() - uploadStartedAt);
      if (remaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remaining));
      }
      window.clearInterval(tick);
      setUploading(false);
      setUploadProgress(0);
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
    if (!noteIdRef.current) {
      markDirty();
      return;
    }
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

  const signalImages = useMemo(
    () => images.filter((image) => isImageAttachment(image.mimeType)),
    [images],
  );
  const signalFiles = useMemo(
    () => images.filter((image) => !isImageAttachment(image.mimeType)),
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
      await holdMs(Date.now(), 1000);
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

  function toggleAudio(item: NoteAudio): void {
    if (playingAudioId === item.id) {
      audioElRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }
    if (!audioElRef.current) {
      audioElRef.current = new Audio();
    }
    const audioEl = audioElRef.current;
    audioEl.pause();
    audioEl.src = item.dataUrl;
    audioEl.onended = () => setPlayingAudioId(null);
    void audioEl.play().then(
      () => setPlayingAudioId(item.id),
      () => setPlayingAudioId(null),
    );
  }

  if (signal) {
    const persisted = Boolean(noteIdRef.current);
    const saveTx =
      saveState === 'saving' ? 'Сохраняю…' : saveState === 'saved' ? 'Сохранено' : 'Автосохранение';
    const saveIc =
      saveState === 'saving' ? (
        <span className="ws-spinner" />
      ) : (
        <SignalIcon name={saveState === 'saved' ? 'check' : 'pencil'} size={13} />
      );
    const aiLabel = improving
      ? 'Улучшаю текст'
      : aiSaved
        ? 'Текст улучшен'
        : 'Улучшить текст с помощью ИИ';
    const aiIcon = improving ? (
      <span className="ws-spinner" />
    ) : (
      <SignalIcon name={aiSaved ? 'check' : 'sparkles'} size={17} />
    );
    const capacity = 4;
    const visibleImages = expandedThumbs ? signalImages : signalImages.slice(0, capacity);
    const hidden = signalImages.length - visibleImages.length;
    const allImagesSaved =
      signalImages.length > 0 && signalImages.every((image) => savedFileIds.has(image.id));
    const totalAtts = images.length + audio.length;
    const words = wordsOf(body);
    const chars = body.length;
    const downloadLabel =
      downloadStage === 'archiving'
        ? 'Архивирую…'
        : downloadStage === 'linking'
          ? 'Создаю ссылку…'
          : downloadStage === 'downloading'
            ? 'Скачиваю…'
            : 'Скачать оригинал';
    const metaDate = persisted
      ? `Создана ${createdAt ? fmtDayShort(createdAt) : 'сегодня'} · обновлена ${updatedAt ? stampLabel(updatedAt) : 'только что'}`
      : 'Создана сегодня · обновлена только что';

    return (
      <>
        {createPortal(
          <div className="ws-layer ws-canvas-layer">
            <div className="ws-canvas-desk" aria-hidden="true" />
            <div
              className="ws-note-canvas"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wsNoteCanvasLabel"
            >
              <header className="ws-note-bar">
                <div className="ws-note-bar-left">
                  <button
                    type="button"
                    className="ws-icon-btn ws-note-back"
                    aria-label="Закрыть заметку"
                    title="Назад к заметкам"
                    onClick={() => void attemptClose()}
                  >
                    <SignalIcon name="arrowLeft" size={18} />
                  </button>
                  <div className="ws-note-bar-title" id="wsNoteCanvasLabel">
                    <span>Заметки</span>
                    <i>/</i>
                    <b>{title.trim() || 'Новая заметка'}</b>
                  </div>
                  <span className={`ws-save ${saveState}`} data-ws-save-state={saveState}>
                    <span className="ws-save-ic">{saveIc}</span>
                    <span className="ws-save-tx">{saveTx}</span>
                  </span>
                </div>
                <div className="ws-note-bar-right">
                  <div className="ws-mode-toggle" role="group" aria-label="Режим заметки">
                    <button
                      type="button"
                      className={mode === 'edit' ? 'active' : ''}
                      aria-pressed={mode === 'edit'}
                      onClick={() => setMode('edit')}
                    >
                      <SignalIcon name="pencil" size={13} />
                      <span>Редактировать</span>
                    </button>
                    <button
                      type="button"
                      className={mode === 'read' ? 'active' : ''}
                      aria-pressed={mode === 'read'}
                      onClick={() => setMode('read')}
                    >
                      <SignalIcon name="notebook" size={13} />
                      <span>Читать</span>
                    </button>
                  </div>
                  <span className="ws-note-bar-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className={`ws-icon-btn ws-ai-btn ${improving ? 'working' : ''} ${
                      aiSaved ? 'done' : ''
                    }`}
                    aria-label={aiLabel}
                    title={
                      improving ? 'Улучшаю…' : aiSaved ? 'Улучшено' : 'Улучшить текст с помощью ИИ'
                    }
                    disabled={improving || !body.trim()}
                    onClick={() => void improveBody()}
                  >
                    {aiIcon}
                  </button>
                  <button
                    type="button"
                    className={`ws-icon-btn ${pinned ? 'on' : ''}`}
                    aria-label={pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                    title={pinned ? 'Открепить' : 'Закрепить'}
                    aria-pressed={pinned}
                    onClick={() => void togglePinned()}
                  >
                    <SignalIcon name={pinned ? 'bookmarkFilled' : 'bookmark'} size={17} />
                  </button>
                  {persisted ? (
                    <button
                      type="button"
                      className="ws-icon-btn danger"
                      aria-label="Удалить заметку"
                      title="Удалить"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <SignalIcon name="trash" size={16} />
                    </button>
                  ) : null}
                </div>
              </header>
              <div
                className="ws-paper-scroll ws-scroll-region"
                ref={paperScrollRef}
                data-ws-linesnap
                tabIndex={-1}
              >
                <article className="ws-paper">
                  <div className="ws-paper-inner">
                    <div className="ws-paper-head">
                      <span className="ws-paper-mark">
                        <SignalIcon name="notebook" size={14} /> Заметка
                      </span>
                      <span className="ws-paper-date">{metaDate}</span>
                    </div>
                    <input
                      className={`ws-note-title-input ${mode === 'read' ? 'is-readonly' : ''}`}
                      type="text"
                      value={title}
                      onChange={(event) => {
                        setTitle(event.target.value);
                        if (error && event.target.value.trim()) setError(null);
                        markDirty();
                      }}
                      placeholder="Заголовок заметки"
                      aria-label="Заголовок заметки"
                      autoComplete="off"
                      maxLength={200}
                      readOnly={mode === 'read'}
                    />
                    <div className="ws-note-meta-line">
                      <span className="ws-note-meta-created">
                        {persisted
                          ? `Создана ${fmtDayShort(createdAt || new Date().toISOString())}`
                          : 'Новая заметка'}
                      </span>
                      <span className="ws-note-meta-right">
                        {audio.length > 0 || signalImages.length > 0 || signalFiles.length > 0 ? (
                          <span className="ws-note-atts">
                            {audio.length > 0 ? (
                              <span className="ws-att-chip audio">
                                <SignalIcon name="music" size={11} /> {audio.length}
                              </span>
                            ) : null}
                            {signalImages.length > 0 ? (
                              <span className="ws-att-chip image">
                                <SignalIcon name="image" size={11} /> {signalImages.length}
                              </span>
                            ) : null}
                            {signalFiles.length > 0 ? (
                              <span className="ws-att-chip file">
                                <SignalIcon name="file" size={11} /> {signalFiles.length}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                        <span className="ws-note-meta-counts">
                          <span>{words}</span> {plural(words, 'слово', 'слова', 'слов')} ·{' '}
                          <span>{chars}</span> {plural(chars, 'знак', 'знака', 'знаков')}
                        </span>
                      </span>
                    </div>
                    {mode === 'read' ? (
                      <div className="ws-note-read">
                        <SignalMarkdown value={body} />
                      </div>
                    ) : (
                      <textarea
                        ref={bodyRef}
                        className="ws-note-body"
                        value={body}
                        onChange={(event) => {
                          setBody(event.target.value);
                          markDirty();
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== 'Tab' || event.shiftKey) return;
                          event.preventDefault();
                          const textarea = event.currentTarget;
                          const start = textarea.selectionStart;
                          const end = textarea.selectionEnd;
                          const next = `${body.slice(0, start)}\t${body.slice(end)}`;
                          setBody(next);
                          markDirty();
                          window.requestAnimationFrame(() => {
                            textarea.selectionStart = start + 1;
                            textarea.selectionEnd = start + 1;
                          });
                        }}
                        placeholder="Пиши как в журнале: мысли, наблюдения, ссылки, списки…"
                        aria-label="Текст заметки"
                        spellCheck={false}
                      />
                    )}
                    <p
                      className={`ws-inline-error ws-note-error ${error ? '' : 'ws-hidden'}`}
                      role="alert"
                    >
                      {error ?? ''}
                    </p>

                    <section className="ws-dock" aria-label="Вложения заметки">
                      <div className="ws-dock-head">
                        <div className="ws-dock-title">
                          <SignalIcon name="paperclip" size={15} />
                          <b>Вложения</b>
                          <span className="ws-attach-count">{totalAtts} / 5</span>
                        </div>
                        <div className="ws-dock-hint">
                          До 5 файлов · документы до 1,5 МБ · фото PNG, JPG, WebP
                        </div>
                      </div>
                      <div
                        className={`ws-drop ${dragOver ? 'over' : ''}`}
                        onDragOver={(event) => {
                          if (!event.dataTransfer.types.includes('Files')) return;
                          event.preventDefault();
                          setDragOver(true);
                        }}
                        onDragLeave={(event) => {
                          if (event.currentTarget.contains(event.relatedTarget as Node | null))
                            return;
                          setDragOver(false);
                        }}
                        onDrop={(event) => {
                          if (!event.dataTransfer.files?.length) return;
                          event.preventDefault();
                          setDragOver(false);
                          void handleFiles(event.dataTransfer.files);
                        }}
                      >
                        <button
                          type="button"
                          className="ws-drop-btn"
                          disabled={uploading || images.length >= 5}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <span className="ws-drop-ic">
                            <SignalIcon name="upload" size={18} />
                          </span>
                          <span className="ws-drop-tx">
                            <b>Добавить файл</b>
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
                          accept={NOTE_ACCEPT}
                          aria-label="Загрузить вложения"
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
                          aria-label="Загрузка вложений"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={uploadProgress}
                        >
                          <i style={{ width: `${uploadProgress}%` }} />
                        </div>
                      ) : null}
                      {signalImages.length ? (
                        <>
                          <div
                            className={`ws-thumbs ws-dock-thumbs ${expandedThumbs ? 'expanded' : ''}`}
                          >
                            {visibleImages.map((image) => (
                              <div key={image.id} className="ws-thumb">
                                <button
                                  type="button"
                                  className="ws-thumb-img"
                                  aria-label={`Открыть ${image.name}`}
                                  onClick={() => {
                                    const index = signalImages.findIndex(
                                      (item) => item.id === image.id,
                                    );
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
                                  onClick={() => void removeImage(image)}
                                >
                                  <SignalIcon name="close" size={11} />
                                </button>
                              </div>
                            ))}
                            {hidden > 0 ? (
                              <button
                                type="button"
                                className="ws-thumb-more"
                                onClick={() => setExpandedThumbs(true)}
                              >
                                <b>+{hidden}</b>
                                <span>{plural(hidden, 'файл', 'файла', 'файлов')}</span>
                              </button>
                            ) : null}
                          </div>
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
                              <SignalIcon
                                name={allImagesSaved ? 'check' : 'folderDown'}
                                size={14}
                              />
                              <span>{allImagesSaved ? 'Сохранено' : 'Сохранить в Файлы'}</span>
                            </button>
                            {expandedThumbs && signalImages.length > capacity ? (
                              <button
                                type="button"
                                className="ws-btn ghost sm"
                                onClick={() => setExpandedThumbs(false)}
                              >
                                Свернуть
                              </button>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                      {audio.length ? (
                        <div className="ws-audio-list">
                          {audio.map((item, index) => {
                            const playing = playingAudioId === item.id;
                            const saved = savedFileIds.has(item.id);
                            return (
                              <div
                                key={item.id}
                                className={`ws-audio-card ${playing ? 'playing' : ''}`}
                                data-audio-id={item.id}
                              >
                                <button
                                  type="button"
                                  className="ws-audio-play"
                                  aria-label={playing ? 'Пауза' : 'Воспроизвести'}
                                  title={playing ? 'Пауза' : 'Воспроизвести'}
                                  onClick={() => toggleAudio(item)}
                                >
                                  <SignalIcon name={playing ? 'pause' : 'play'} size={16} />
                                </button>
                                <div className="ws-audio-main">
                                  <div className="ws-audio-top">
                                    <b title={item.name}>{item.name}</b>
                                    <span>{fmtBytes(item.sizeBytes)} · аудио</span>
                                  </div>
                                  <div className="ws-audio-wave" aria-hidden="true">
                                    {waveBars(index + 1)}
                                  </div>
                                  <div className="ws-audio-progress">
                                    <i style={{ animationDuration: '60s' }} />
                                  </div>
                                  <div className="ws-audio-actions">
                                    <button
                                      type="button"
                                      className="ws-btn sm"
                                      onClick={() => triggerDownload(item.name, item.dataUrl)}
                                    >
                                      <SignalIcon name="download" size={13} />
                                      <span>Скачать оригинал</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="ws-btn sm"
                                      disabled={saved || savingFileId === item.id}
                                      onClick={() => void handleSaveToFiles(item)}
                                    >
                                      <SignalIcon name={saved ? 'check' : 'folderDown'} size={13} />
                                      <span>{saved ? 'Сохранено' : 'Сохранить в Файлы'}</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                      {signalFiles.length ? (
                        <div className="ws-att-files">
                          {signalFiles.map((file) => {
                            const saved = savedFileIds.has(file.id);
                            const isPdf = file.mimeType === 'application/pdf';
                            return (
                              <div key={file.id} className="ws-att-file" data-att-id={file.id}>
                                <span className="ws-att-file-ic">
                                  <SignalIcon name={isPdf ? 'fileText' : 'file'} size={16} />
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
                                    disabled={saved || savingFileId === file.id}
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
                                    onClick={() => void removeImage(file)}
                                  >
                                    <SignalIcon name="close" size={14} />
                                  </button>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                      {images.length === 0 && audio.length === 0 && !uploading ? (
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
                </article>
              </div>
            </div>
          </div>,
          document.body,
        )}

        <SignalConfirm
          open={confirmDelete}
          title="Удалить заметку?"
          description="Заметка будет удалена без возможности восстановления."
          confirmLabel="Удалить"
          cancelLabel="Отмена"
          busy={deleting}
          error={error}
          onConfirm={() => void confirmArchive()}
          onCancel={() => setConfirmDelete(false)}
        />

        {viewerIndex !== null && viewerImages.length > 0 ? (
          <SignalImageViewer
            images={viewerImages.map((image) => ({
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
        title="Заметка"
        titleIcon={
          <TitleSaveIcon state={saveState}>
            <NotebookIcon />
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
          <>
            <Button
              variant="ghost"
              className="h-9 w-9 p-0"
              onClick={() => void improveBody()}
              aria-label={
                improving
                  ? 'Улучшаю текст'
                  : aiSaved
                    ? 'Текст улучшен'
                    : 'Улучшить текст с помощью ИИ'
              }
              title={improving ? 'Улучшаю…' : aiSaved ? 'Улучшено' : 'Улучшить текст с помощью ИИ'}
              disabled={improving || !body.trim()}
            >
              {improving ? (
                <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-zinc-400 border-t-transparent" />
              ) : aiSaved ? (
                <CheckIcon className="h-5 w-5 text-emerald-600" />
              ) : (
                <NavIcon name="ai" className="h-5 w-5" />
              )}
            </Button>
            {noteIdRef.current ? (
              <>
                <Button
                  variant="ghost"
                  className="h-9 w-9 p-0"
                  onClick={() => void togglePinned()}
                  aria-label={pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                  title={pinned ? 'Открепить' : 'Закрепить'}
                >
                  <BookmarkIcon filled={pinned} className="h-5 w-5" />
                </Button>
                <Button
                  variant="ghost"
                  className="h-9 w-9 p-0 text-zinc-500 hover:text-red-700"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Удалить заметку"
                  title="Удалить"
                >
                  <TrashIcon className="h-5 w-5" />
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
              editable
              adding={uploading}
              emptyText="Прикреплённых файлов нет"
              onFiles={(files) => void handleFiles(files)}
              onRemove={(image) => void removeImage(image)}
              onSaveToFiles={handleSaveToFiles}
              onSaveAudioToFiles={handleSaveToFiles}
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
          <div className="shrink-0 px-6 pb-2 pt-5">
            <Input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                markDirty();
              }}
              placeholder="Заголовок заметки"
              aria-label="Заголовок заметки"
              className="ui2-borderless-input border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight shadow-none focus:border-0 focus:ring-0"
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col px-6 pb-5 pt-2">
            <NoteEditor
              value={body}
              onChange={(value) => {
                setBody(value);
                markDirty();
              }}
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
