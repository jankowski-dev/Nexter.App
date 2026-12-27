import { fetchSystemStatus } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import type { SystemStatus } from '@nexter/contracts';
import { SignalError, SignalIcon, SignalLoading, SignalNote } from './signal-settings-ui';

function count(value: number): string {
  return value.toLocaleString('ru-RU');
}

export function SystemStatusPage({ signalEmbedded = false }: { signalEmbedded?: boolean } = {}) {
  const status = useQuery({
    queryKey: ['system-status'],
    queryFn: fetchSystemStatus,
    refetchInterval: 30_000,
  });

  return (
    <>
      {!signalEmbedded ? <h2>Состояние системы</h2> : null}
      <p>Котировки, фоновые задачи, свопы и провайдеры. Только просмотр.</p>
      {status.isPending ? <SignalLoading label="Загружаю состояние системы…" /> : null}
      {status.isError ? (
        <SignalError
          message={toRussianError(status.error, 'Не удалось загрузить состояние системы')}
          onRetry={() => void status.refetch()}
        />
      ) : null}
      {status.data ? (
        <SignalStatusBody
          data={status.data}
          onRefresh={() => void status.refetch()}
          refreshing={status.isFetching}
        />
      ) : null}
    </>
  );
}

function SignalStatusBody({
  data,
  onRefresh,
  refreshing,
}: {
  data: SystemStatus;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const quoteTone = data.quotes.missing > 0 || data.quotes.stale15m > 0 ? 'warn' : 'pos';
  const botTone = data.bots.stale > 0 || data.bots.errors24h > 0 ? 'warn' : 'pos';
  const swapTone = data.swaps.unaccounted > 0 || data.swaps.stuck > 0 ? 'neg' : 'pos';
  const reconTone =
    data.reconciliation.lastStatus === 'FAILED'
      ? 'neg'
      : data.reconciliation.lastStatus
        ? 'pos'
        : 'neutral';
  return (
    <>
      <div
        className="fa-main-action-bar"
        style={{ justifyContent: 'space-between', marginBottom: 12 }}
      >
        <span className="fa-small fa-muted">
          Обновлено {formatRelativeTime(data.generatedAt)} · версия {data.version} · {data.nodeEnv}
        </span>
        <button type="button" className="fa-btn sm" onClick={onRefresh} disabled={refreshing}>
          <SignalIcon name="refresh" size={12} />
          {refreshing ? 'Обновляю…' : 'Обновить'}
        </button>
      </div>

      <div className="fa-grid-3" style={{ marginBottom: 12 }}>
        <div className="fa-kpi">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <small>База данных</small>
            <span className={`fa-badge ${data.database.ok ? 'pos' : 'neg'}`}>
              {data.database.ok ? 'OK' : 'Ошибка'}
            </span>
          </div>
          <b>{data.database.ok ? `${data.database.latencyMs} мс` : 'Ошибка'}</b>
          <span className="sub">Health-check соединения</span>
        </div>
        <div className="fa-kpi">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <small>Котировки</small>
            <span className={`fa-badge ${quoteTone}`}>
              {quoteTone === 'pos' ? 'OK' : 'Внимание'}
            </span>
          </div>
          <b>
            {count(data.quotes.quoted)} / {count(data.quotes.assets)}
          </b>
          <span className="sub">
            {data.quotes.lastFetchedAt
              ? `Последнее обновление ${formatRelativeTime(data.quotes.lastFetchedAt)}`
              : 'Обновлений ещё не было'}
          </span>
        </div>
        <div className="fa-kpi">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <small>Роботы</small>
            <span className={`fa-badge ${botTone}`}>{botTone === 'pos' ? 'OK' : 'Внимание'}</span>
          </div>
          <b>{count(data.bots.running)} запущено</b>
          <span className="sub">
            {data.bots.stale > 0
              ? `Без свежего тика: ${data.bots.stale}`
              : data.bots.lastTickAt
                ? `Последний тик ${formatRelativeTime(data.bots.lastTickAt)}`
                : 'Тиков ещё не было'}
          </span>
        </div>
        <div className="fa-kpi">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <small>Свопы</small>
            <span className={`fa-badge ${swapTone}`}>{swapTone === 'pos' ? 'OK' : 'Внимание'}</span>
          </div>
          <b>{count(data.swaps.active)} активных</b>
          <span className="sub">
            Без учёта: {data.swaps.unaccounted} · зависло: {data.swaps.stuck}
          </span>
        </div>
        <div className="fa-kpi">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <small>Снимки</small>
            <span className={`fa-badge ${data.snapshots.lastCapturedAt ? 'pos' : 'neutral'}`}>
              {data.snapshots.lastCapturedAt ? 'Есть' : 'Нет'}
            </span>
          </div>
          <b>{data.snapshots.lastCapturedAt ? 'Есть' : 'Нет'}</b>
          <span className="sub">
            {data.snapshots.lastCapturedAt
              ? `Последний ${formatRelativeTime(data.snapshots.lastCapturedAt)}`
              : 'Ещё не создавались'}
          </span>
        </div>
      </div>

      <div className="fa-card" style={{ marginBottom: 12 }}>
        <div className="fa-card-head">
          <div>
            <h3>Сверка свопов</h3>
            <small>Отставание индексера, очередь починки учёта и кошельки вне наблюдения.</small>
          </div>
        </div>
        <div className="fa-param-grid">
          <div>
            Отставание индексера
            <b>{count(data.swapReconciler.indexerLagBlocks)} блоков</b>
          </div>
          <div>
            Очередь починки
            <b>{count(data.swapReconciler.dueRepairs)}</b>
          </div>
          <div>
            Кошельки без наблюдения
            <b>{count(data.swapReconciler.unwatchedActiveWallets)}</b>
          </div>
          <div>
            Самая старая незавершённая
            <b>
              {data.swapReconciler.oldestUnresolvedSwapAgeSeconds === null
                ? '—'
                : `${count(data.swapReconciler.oldestUnresolvedSwapAgeSeconds)} с`}
            </b>
          </div>
        </div>
      </div>

      <div className="fa-grid-2" style={{ marginBottom: 12 }}>
        <div className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Возможности</h3>
              <small>Флаги окружения без адресов и секретов.</small>
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '6px 14px',
            }}
          >
            {(
              [
                ['Котировки', data.flags.marketQuotesEnabled, true],
                ['Роботы', data.flags.botRunnerEnabled, true],
                ['Снимки', data.flags.portfolioSnapshotsEnabled, true],
                ['Сверка', data.flags.reconciliationEnabled, true],
                ['Swap', data.flags.swapEnabled, true],
                ['Исполнение', data.flags.swapExecutionEnabled, true],
                ['Kill switch', data.flags.swapKillSwitch, false],
                ['Swap reconciler', data.flags.swapReconcilerEnabled, true],
                ['Reconciler dry-run', data.flags.swapReconcilerDryRun, true],
                ['Repair worker', data.flags.swapRepairEnabled, true],
                ['RPC BSC', data.flags.rpcConfigured.bsc, true],
                ['RPC Ethereum', data.flags.rpcConfigured.ethereum, true],
              ] as Array<[string, boolean, boolean]>
            ).map(([label, value, goodWhenTrue]) => {
              const ok = goodWhenTrue ? value : !value;
              return (
                <div
                  key={label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontSize: 12,
                    padding: '3px 0',
                  }}
                >
                  <span className="fa-muted">{label}</span>
                  <span className={`fa-badge ${ok ? 'pos' : 'warn'}`}>{value ? 'ON' : 'OFF'}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Интервалы</h3>
              <small>Как часто запускаются фоновые процессы.</small>
            </div>
          </div>
          <div className="fa-list">
            {(
              [
                ['Котировки', data.intervals.marketQuoteSeconds],
                ['CoinGecko', data.intervals.marketQuoteCoinGeckoSeconds],
                ['Роботы', data.intervals.botRunnerSeconds],
                ['Снимки', data.intervals.portfolioSnapshotSeconds],
                ['Индексер', data.intervals.reconciliationIndexSeconds],
                ['Swap tracker', data.intervals.swapTrackSeconds],
                ['Swap reconciler', data.intervals.swapReconcilerSeconds],
              ] as Array<[string, number]>
            ).map(([label, seconds]) => (
              <div className="fa-list-row" key={label} style={{ padding: '7px 10px' }}>
                <span className="fa-list-main">
                  <b>{label}</b>
                </span>
                <span className="fa-list-val">
                  <b>{seconds} с</b>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="fa-card" style={{ marginBottom: 12 }}>
        <div className="fa-card-head">
          <div>
            <h3>Котировки по источникам</h3>
            <small>
              {count(data.quotes.missing)} без котировки · {count(data.quotes.stale15m)} старше 15
              минут
            </small>
          </div>
        </div>
        <div className="fa-toolbar">
          {Object.entries(data.quotes.bySource).length === 0 ? (
            <span className="fa-small fa-muted">Источников пока нет.</span>
          ) : (
            Object.entries(data.quotes.bySource).map(([source, value]) => (
              <span key={source} className="fa-badge info">
                {source}: {count(value)}
              </span>
            ))
          )}
        </div>
      </div>

      <div className="fa-card" style={{ marginBottom: 12 }}>
        <div className="fa-card-head">
          <div>
            <h3>Внешние провайдеры</h3>
            <small>Запросы за последние 24 часа.</small>
          </div>
        </div>
        {data.externalApis.length === 0 ? (
          <div className="fa-small fa-muted">Запросов не было.</div>
        ) : (
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Провайдер</th>
                  <th style={{ textAlign: 'right' }}>Запросы</th>
                  <th style={{ textAlign: 'right' }}>Ошибки</th>
                  <th style={{ textAlign: 'right' }}>Доля</th>
                  <th style={{ textAlign: 'right' }}>p95</th>
                  <th style={{ textAlign: 'right' }}>Последний</th>
                </tr>
              </thead>
              <tbody>
                {data.externalApis.map((api) => (
                  <tr key={api.provider}>
                    <td style={{ fontFamily: 'var(--nx-font-mono)', fontSize: 11.5 }}>
                      {api.provider}
                    </td>
                    <td style={{ textAlign: 'right' }}>{count(api.calls24h)}</td>
                    <td style={{ textAlign: 'right' }}>{count(api.errors24h)}</td>
                    <td style={{ textAlign: 'right' }}>{api.errorRatePct}%</td>
                    <td style={{ textAlign: 'right' }}>
                      {api.p95LatencyMs === null ? '—' : `${api.p95LatencyMs} мс`}
                    </td>
                    <td style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--muted)' }}>
                      {api.lastCallAt ? formatDateTime(api.lastCallAt) : '—'}
                      {api.lastStatus ? ` · ${api.lastStatus}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="fa-card" style={{ marginBottom: 12 }}>
        <div className="fa-card-head">
          <div>
            <h3>Индексер</h3>
            <small>Watch-only адреса и последние проиндексированные блоки.</small>
          </div>
        </div>
        {data.indexer.length === 0 ? (
          <div className="fa-small fa-muted">Адресов для индексации нет.</div>
        ) : (
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Сеть</th>
                  <th style={{ textAlign: 'right' }}>Адреса</th>
                  <th style={{ textAlign: 'right' }}>Блок</th>
                  <th style={{ textAlign: 'right' }}>Переводы</th>
                  <th style={{ textAlign: 'right' }}>Обновлено</th>
                </tr>
              </thead>
              <tbody>
                {data.indexer.map((row) => (
                  <tr key={row.chain}>
                    <td style={{ fontFamily: 'var(--nx-font-mono)', fontSize: 11.5 }}>
                      {row.chain}
                    </td>
                    <td style={{ textAlign: 'right' }}>{count(row.addresses)}</td>
                    <td style={{ textAlign: 'right' }}>{row.lastIndexedBlock ?? '—'}</td>
                    <td style={{ textAlign: 'right' }}>{count(row.transfers)}</td>
                    <td style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--muted)' }}>
                      {row.lastIndexedAt ? formatDateTime(row.lastIndexedAt) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="fa-card" style={{ marginBottom: 12 }}>
        <div className="fa-card-head">
          <div>
            <h3>Сверка</h3>
            <small>Последний запуск сверки и расхождения.</small>
          </div>
        </div>
        <div className="fa-toolbar">
          <span className={`fa-badge ${reconTone}`}>
            {data.reconciliation.lastStatus ?? 'Нет запусков'}
          </span>
          <span className="fa-small fa-muted">
            {data.reconciliation.lastRunAt
              ? formatDateTime(data.reconciliation.lastRunAt)
              : 'Сверка ещё не запускалась'}
          </span>
          {data.reconciliation.issues > 0 ? (
            <span className="fa-badge warn">Расхождений: {data.reconciliation.issues}</span>
          ) : null}
          {data.reconciliation.lastError ? (
            <span className="fa-small" style={{ color: 'var(--danger)' }}>
              {data.reconciliation.lastError}
            </span>
          ) : null}
        </div>
      </div>

      <div className="fa-card" style={{ marginBottom: 12 }}>
        <div className="fa-card-head">
          <div>
            <h3>Предупреждения</h3>
            <small>Активные проблемы окружения и данных.</small>
          </div>
        </div>
        {data.warnings.length === 0 ? (
          <SignalNote>Критических предупреждений нет.</SignalNote>
        ) : (
          <div className="fa-list">
            {data.warnings.map((warning) => (
              <div className="fa-list-row" key={warning.code} style={{ padding: '8px 10px' }}>
                <span
                  className={`fa-badge ${warning.severity === 'error' ? 'neg' : warning.severity === 'warning' ? 'warn' : 'info'}`}
                >
                  {warning.severity}
                </span>
                <span className="fa-list-main">
                  <b>{warning.message}</b>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
