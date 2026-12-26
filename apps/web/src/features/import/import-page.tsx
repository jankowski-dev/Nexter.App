import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState, type ChangeEvent } from 'react';
import {
  commitImport,
  fetchImport,
  fetchImports,
  previewNotionImport,
  rollbackImport,
  type ImportResponse,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { readJsonArrayText, type FileKey } from './import-page/helpers';
import { ImportFilesCard } from './import-page/import-files-card';
import { ImportHistoryCard } from './import-page/import-history-card';
import { ImportSummarySections } from './import-page/import-summary';

export function ImportPage() {
  const [files, setFiles] = useState<Record<FileKey, File | null>>({
    source: null,
    orders: null,
    transactions: null,
  });
  const [preview, setPreview] = useState<ImportResponse | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const confirm = useConfirm();

  const importsQuery = useQuery({
    queryKey: ['imports'],
    queryFn: fetchImports,
  });

  const previewMutation = useMutation({
    mutationFn: previewNotionImport,
    onSuccess: (data) => {
      setPreview(data);
      setLocalError(null);
      void queryClient.invalidateQueries({ queryKey: ['imports'] });
    },
    onError: (error) => {
      setPreview(null);
      setLocalError(toRussianError(error, 'Не удалось выполнить предпросмотр'));
    },
  });

  const commitMutation = useMutation({
    mutationFn: commitImport,
    onSuccess: (data) => {
      setPreview(data);
      setLocalError(null);
      void queryClient.invalidateQueries({ queryKey: ['imports'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (error) => {
      setLocalError(toRussianError(error, 'Не удалось применить импорт'));
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: rollbackImport,
    onSuccess: (data) => {
      setPreview(data);
      setLocalError(null);
      void queryClient.invalidateQueries({ queryKey: ['imports'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (error) => {
      setLocalError(toRussianError(error, 'Не удалось откатить импорт'));
    },
  });

  const loadMutation = useMutation({
    mutationFn: fetchImport,
    onSuccess: (data) => {
      setPreview(data);
      setLocalError(null);
    },
    onError: (error) => {
      setLocalError(toRussianError(error, 'Не удалось открыть импорт'));
    },
  });

  const busy =
    previewMutation.isPending ||
    commitMutation.isPending ||
    rollbackMutation.isPending ||
    loadMutation.isPending;

  const canPreview = Boolean(files.source && files.orders && files.transactions);
  const summary = preview?.import.summary;
  const rowCounts =
    preview?.rows?.reduce<Record<string, number>>((counts, row) => {
      counts[row.status] = (counts[row.status] ?? 0) + 1;
      return counts;
    }, {}) ?? {};

  function handleFile(key: FileKey) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0] ?? null;
      setFiles((current) => ({ ...current, [key]: file }));
      setPreview(null);
      setLocalError(null);
    };
  }

  async function handlePreview() {
    setPreview(null);
    setLocalError(null);

    try {
      const [source, orders, transactions] = await Promise.all([
        readJsonArrayText(files.source),
        readJsonArrayText(files.orders),
        readJsonArrayText(files.transactions),
      ]);

      previewMutation.mutate({
        fileName: `notion-export-${new Date().toISOString().slice(0, 10)}.json`,
        source,
        orders,
        transactions,
      });
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Не удалось прочитать файлы');
    }
  }

  async function handleCommit() {
    if (!preview) return;

    if (
      !(await confirm({
        title: 'Применить импорт?',
        description:
          'Будут созданы проводки, лоты и цены. Действие можно откатить, пока нет более поздних операций.',
        confirmLabel: 'Применить',
        variant: 'primary',
      }))
    ) {
      return;
    }

    commitMutation.mutate(preview.import.id);
  }

  async function handleRollback() {
    if (!preview) return;

    if (
      !(await confirm({
        title: 'Откатить импорт?',
        description:
          'Все созданные им проводки, лоты, группы и цены будут удалены. Это возможно только для последнего импорта без более поздних операций.',
        confirmLabel: 'Откатить',
        variant: 'danger',
      }))
    ) {
      return;
    }

    rollbackMutation.mutate(preview.import.id);
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Импорт из Notion</h1>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">
            Загрузите три JSON-файла из Notion: Source, Orders и Transactions. Сначала выполняется
            предпросмотр с восстановлением контрольных сумм; данные попадут в учёт только после
            подтверждения.
          </p>
        </div>
        <Link
          to="/dashboard"
          className="shrink-0 text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          Дашборд →
        </Link>
      </div>

      <ImportFilesCard
        files={files}
        onFileChange={handleFile}
        canPreview={canPreview}
        busy={busy}
        onPreview={() => void handlePreview()}
        previewPending={previewMutation.isPending}
        preview={preview}
        onCommit={() => void handleCommit()}
        commitPending={commitMutation.isPending}
        onRollback={() => void handleRollback()}
        rollbackPending={rollbackMutation.isPending}
      />

      {localError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {localError}
        </div>
      ) : null}

      {summary ? (
        <ImportSummarySections summary={summary} preview={preview} rowCounts={rowCounts} />
      ) : null}

      <ImportHistoryCard
        pending={importsQuery.isPending}
        isError={importsQuery.isError}
        fetching={importsQuery.isFetching}
        imports={importsQuery.data?.imports ?? []}
        onRefresh={() => void importsQuery.refetch()}
        onOpen={(id) => loadMutation.mutate(id)}
        busy={busy}
      />
    </div>
  );
}
