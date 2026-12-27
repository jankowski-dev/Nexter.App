import { toRussianError } from '@/lib/error-messages';
import { downloadExport } from '@/lib/api';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { SignalIcon, SignalNote, SetRow } from './signal-settings-ui';

const datasets = [
  ['transactions', 'Транзакции', 'Все покупки, продажи, переводы и корректировки.'],
  ['positions', 'Позиции', 'Открытые лоты и остатки по активам.'],
  ['trade-groups', 'Сделки', 'Группы сделок с реализованным и нереализованным PL.'],
] as const;

export function ExportSettingsPage() {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const exportMutation = useMutation({
    mutationFn: ({
      dataset,
      format,
    }: {
      dataset: 'transactions' | 'positions' | 'trade-groups';
      format: 'csv' | 'json';
    }) => downloadExport(dataset, format, {}),
    onSuccess: (_data, variables) => {
      setNotice(`Экспорт ${variables.dataset}.${variables.format} скачан.`);
      setError(null);
    },
    onError: (err) => {
      setNotice(null);
      setError(toRussianError(err, 'Не удалось скачать экспорт'));
    },
  });

  return (
    <>
      <h2>Экспорт</h2>
      <p>Выгрузка данных в CSV и JSON, а также импорт истории.</p>
      <SetRow
        noBorder
        title="Файлы"
        desc="CSV удобен для таблиц, JSON — для полного набора полей и повторной обработки."
      >
        {notice ? (
          <span className="fa-small" style={{ color: 'var(--success)' }}>
            {notice}
          </span>
        ) : null}
        {error ? (
          <span className="fa-small" role="alert" style={{ color: 'var(--danger)' }}>
            {error}
          </span>
        ) : null}
      </SetRow>
      <div className="fa-grid-3">
        {datasets.map(([dataset, label, description]) => (
          <div key={dataset} className="fa-strategy-card" style={{ marginBottom: 0 }}>
            <div className="head">
              <span className="fa-ic-square ice" style={{ width: 28, height: 28, borderRadius: 9 }}>
                <SignalIcon name="copy" size={14} />
              </span>
              <h4>{label}</h4>
            </div>
            <p>{description}</p>
            <div className="fa-main-action-bar">
              <button
                type="button"
                className="fa-btn sm primary"
                onClick={() => exportMutation.mutate({ dataset, format: 'csv' })}
                disabled={exportMutation.isPending}
              >
                CSV
              </button>
              <button
                type="button"
                className="fa-btn sm"
                onClick={() => exportMutation.mutate({ dataset, format: 'json' })}
                disabled={exportMutation.isPending}
              >
                JSON
              </button>
            </div>
          </div>
        ))}
      </div>

      <SetRow
        title="Импорт"
        desc="Перенос истории из Notion: счета, категории, операции и переводы. Импорт выполняется в отдельном разделе с предпросмотром и откатом."
      >
        <Link to="/import" className="fa-btn sm">
          Открыть импорт
        </Link>
        <Link to="/settings/data" className="fa-btn sm">
          Счета и справочники
        </Link>
      </SetRow>
      <div style={{ marginTop: 12 }}>
        <SignalNote>
          Экспорт формируется на сервере и скачивается файлом. Импорт истории не изменяет данные без
          предпросмотра и подтверждения.
        </SignalNote>
      </div>
    </>
  );
}
