import { fetchAuditLog } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { SignalError, SignalLoading } from './signal-settings-ui';

export function AuditSettingsPage() {
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const deferredAction = useDeferredValue(action);
  const deferredEntity = useDeferredValue(entityType);
  const audit = useInfiniteQuery({
    queryKey: ['audit-log', deferredAction, deferredEntity],
    queryFn: ({ pageParam }) =>
      fetchAuditLog({
        limit: 50,
        cursor: pageParam ?? undefined,
        action: deferredAction || undefined,
        entityType: deferredEntity || undefined,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
  });
  const rows = audit.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <>
      <h2>Аудит</h2>
      <p>Журнал действий. Записи доступны только владельцу.</p>
      <div className="fa-toolbar" style={{ marginBottom: 12 }}>
        <label className="fa-search-input">
          <input
            placeholder="Фильтр по action, например import."
            value={action}
            onChange={(event) => setAction(event.target.value)}
            aria-label="Фильтр по действию"
          />
        </label>
        <label className="fa-search-input">
          <input
            placeholder="Фильтр по entityType, например transaction"
            value={entityType}
            onChange={(event) => setEntityType(event.target.value)}
            aria-label="Фильтр по типу объекта"
          />
        </label>
      </div>

      {audit.isPending ? <SignalLoading label="Загружаю аудит…" /> : null}
      {audit.isError ? (
        <SignalError
          message={toRussianError(audit.error, 'Не удалось загрузить аудит')}
          onRetry={() => void audit.refetch()}
        />
      ) : null}

      {!audit.isPending && !audit.isError ? (
        <>
          <div className="fa-small fa-muted" style={{ marginBottom: 6 }}>
            Записи · {rows.length}
          </div>
          {rows.length === 0 ? (
            <div className="fa-empty">Записей нет.</div>
          ) : (
            <div className="fa-table-wrap">
              <table className="fa-table">
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Действие</th>
                    <th>Объект</th>
                    <th>Детали</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((entry) => (
                    <tr key={entry.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(entry.createdAt)}</td>
                      <td style={{ fontFamily: 'var(--nx-font-mono)', fontSize: 11.5 }}>
                        {entry.action}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {entry.entityType} · {entry.entityId?.slice(0, 8) ?? '—'}
                      </td>
                      <td
                        style={{
                          maxWidth: 420,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontFamily: 'var(--nx-font-mono)',
                          fontSize: 11,
                          color: 'var(--muted)',
                        }}
                        title={entry.after ? JSON.stringify(entry.after) : undefined}
                      >
                        {entry.after ? JSON.stringify(entry.after) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {audit.hasNextPage ? (
            <div className="fa-main-action-bar" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="fa-btn"
                onClick={() => void audit.fetchNextPage()}
                disabled={audit.isFetchingNextPage}
              >
                {audit.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
