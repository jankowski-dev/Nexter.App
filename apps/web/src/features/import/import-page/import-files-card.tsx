import type { ChangeEvent } from 'react';
import type { ImportResponse } from '@nexter/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FILE_HINTS, FILE_LABELS, formatDate, type FileKey } from './helpers';

export function ImportFilesCard({
  files,
  onFileChange,
  canPreview,
  busy,
  onPreview,
  previewPending,
  preview,
  onCommit,
  commitPending,
  onRollback,
  rollbackPending,
}: {
  files: Record<FileKey, File | null>;
  onFileChange: (key: FileKey) => (event: ChangeEvent<HTMLInputElement>) => void;
  canPreview: boolean;
  busy: boolean;
  onPreview: () => void;
  previewPending: boolean;
  preview: ImportResponse | null;
  onCommit: () => void;
  commitPending: boolean;
  onRollback: () => void;
  rollbackPending: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Файлы экспорта</CardTitle>
          <CardDescription>
            Экспорт не сохраняется в репозитории. Строки хранятся в staging-таблицах импорта; audit
            log получает только сводку.
          </CardDescription>
        </div>
      </CardHeader>

      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(FILE_LABELS) as FileKey[]).map((key) => (
          <label key={key} className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-600">{FILE_LABELS[key]}</span>
            <input
              type="file"
              accept="application/json,.json"
              onChange={onFileChange(key)}
              className="block w-full cursor-pointer rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 outline-none transition-colors file:mr-3 file:rounded file:border-0 file:bg-zinc-100 file:px-3 file:py-1 file:text-sm file:text-zinc-700 hover:border-zinc-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
            <span className="mt-1 block truncate text-xs text-zinc-500">
              {files[key]?.name ?? FILE_HINTS[key]}
            </span>
          </label>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button onClick={onPreview} disabled={!canPreview || busy}>
          {previewPending ? 'Читаю файлы…' : 'Предпросмотр'}
        </Button>
        {preview?.import.status === 'preview' ? (
          <Button
            variant="secondary"
            onClick={onCommit}
            disabled={busy || preview?.import.summary.errors.length !== 0}
          >
            {commitPending ? 'Применяю…' : 'Подтвердить импорт'}
          </Button>
        ) : null}
        {preview?.import.status === 'committed' ? (
          <Button variant="secondary" onClick={onRollback} disabled={busy}>
            {rollbackPending ? 'Откатываю…' : 'Откатить импорт'}
          </Button>
        ) : null}
        {preview ? (
          <span className="text-xs text-zinc-500">
            {preview.import.fileName ?? 'без имени'} · {formatDate(preview.import.createdAt)}
          </span>
        ) : null}
      </div>
    </Card>
  );
}
