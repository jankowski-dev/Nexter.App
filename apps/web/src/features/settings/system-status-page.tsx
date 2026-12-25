import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchSystemStatus } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { SystemStatus } from '@nexter/contracts';
import { SignalError, SignalIcon, SignalLoading, SignalNote } from './signal-settings-ui';

function count(value: number): string {
  return value.toLocaleString('ru-RU');
}

function StatusTile({
  title,
  value,
  hint,
  tone = 'neutral',
}: {
  title: string;
  value: string;
  hint: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  return (
    <Card className="h-full">
      <div className="flex items-start justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        <Badge tone={tone}>
          {tone === 'success'
            ? 'OK'
            : tone === 'danger'
              ? 'Ошибка'
              : tone === 'warning'
                ? 'Внимание'
                : 'Инфо'}
        </Badge>
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-900">
        {value}
      </div>
      <CardDescription>{hint}</CardDescription>
    </Card>
  );
}

function severityTone(severity: SystemStatus['warnings'][number]['severity']) {
  return severity === 'error' ? 'danger' : severity === 'warning' ? 'warning' : 'info';
}

export function SystemStatusPage({ signalEmbedded = false }: { signalEmbedded?: boolean } = {}) {
  const signal = useSignalDesign();
  const status = useQuery({
    queryKey: ['system-status'],
    queryFn: fetchSystemStatus,
    refetchInterval: 30_000,
  });

  if (signal) {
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Состояние системы"
        subtitle="Котировки, фоновые задачи, свопы и провайдеры. Только просмотр."
        actions={
          <Button variant="secondary" asChild>
            <Link to="/settings">Назад</Link>
          </Button>
        }
      />

      {status.isPending ? <LoadingRows rows={8} /> : null}
      {status.isError ? (
        <ErrorState
          message={toRussianError(status.error, 'Не удалось загрузить состояние системы')}
          onRetry={() => void status.refetch()}
        />
      ) : null}

      {status.data ? (
        <StatusBody
          data={status.data}
          onRefresh={() => void status.refetch()}
          refreshing={status.isFetching}
        />
      ) : null}
    </div>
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

function StatusBody({
  data,
  onRefresh,
  refreshing,
}: {
  data: SystemStatus;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const quoteTone = data.quotes.missing > 0 || data.quotes.stale15m > 0 ? 'warning' : 'success';
  const botTone = data.bots.stale > 0 || data.bots.errors24h > 0 ? 'warning' : 'success';
  const swapTone = data.swaps.unaccounted > 0 || data.swaps.stuck > 0 ? 'danger' : 'success';
  const reconTone =
    data.reconciliation.lastStatus === 'FAILED'
      ? 'danger'
      : data.reconciliation.lastStatus
        ? 'success'
        : 'neutral';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-500">
        <span>
          Обновлено {formatRelativeTime(data.generatedAt)} · версия {data.version} · {data.nodeEnv}
        </span>
        <Button variant="secondary" onClick={onRefresh} disabled={refreshing}>
          {refreshing ? 'Обновляю…' : 'Обновить'}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <StatusTile
          title="База данных"
          value={data.database.ok ? `${data.database.latencyMs} мс` : 'Ошибка'}
          hint="Health-check соединения"
          tone={data.database.ok ? 'success' : 'danger'}
        />
        <StatusTile
          title="Котировки"
          value={`${count(data.quotes.quoted)} / ${count(data.quotes.assets)}`}
          hint={
            data.quotes.lastFetchedAt
              ? `Последнее обновление ${formatRelativeTime(data.quotes.lastFetchedAt)}`
              : 'Обновлений ещё не было'
          }
          tone={quoteTone}
        />
        <StatusTile
          title="Роботы"
          value={`${count(data.bots.running)} запущено`}
          hint={
            data.bots.stale > 0
              ? `Без свежего тика: ${data.bots.stale}`
              : data.bots.lastTickAt
                ? `Последний тик ${formatRelativeTime(data.bots.lastTickAt)}`
                : 'Тиков ещё не было'
          }
          tone={botTone}
        />
        <StatusTile
          title="Свопы"
          value={`${count(data.swaps.active)} активных`}
          hint={`Без учёта: ${data.swaps.unaccounted} · зависло: ${data.swaps.stuck}`}
          tone={swapTone}
        />
        <StatusTile
          title="Снимки"
          value={data.snapshots.lastCapturedAt ? 'Есть' : 'Нет'}
          hint={
            data.snapshots.lastCapturedAt
              ? `Последний ${formatRelativeTime(data.snapshots.lastCapturedAt)}`
              : 'Ещё не создавались'
          }
          tone={data.snapshots.lastCapturedAt ? 'success' : 'neutral'}
        />
      </div>

      <Card>
        <CardTitle hint="Отставание индексера, очередь починки учёта и кошельки вне наблюдения.">
          Сверка свопов
        </CardTitle>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div>
            <p className="text-xs text-zinc-500">Отставание индексера</p>
            <p className="font-mono text-lg font-semibold">
              {count(data.swapReconciler.indexerLagBlocks)} блоков
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Очередь починки</p>
            <p className="font-mono text-lg font-semibold">
              {count(data.swapReconciler.dueRepairs)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Кошельки без наблюдения</p>
            <p className="font-mono text-lg font-semibold">
              {count(data.swapReconciler.unwatchedActiveWallets)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Самая старая незавершённая</p>
            <p className="font-mono text-lg font-semibold">
              {data.swapReconciler.oldestUnresolvedSwapAgeSeconds === null
                ? '—'
                : `${count(data.swapReconciler.oldestUnresolvedSwapAgeSeconds)} с`}
            </p>
          </div>
        </div>
      </Card>

      <div className="gap-4 lg:grid lg:grid-cols-2">
        <Card>
          <CardTitle hint="Флаги окружения без адресов и секретов.">Возможности</CardTitle>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <Flag label="Котировки" value={data.flags.marketQuotesEnabled} />
            <Flag label="Роботы" value={data.flags.botRunnerEnabled} />
            <Flag label="Снимки" value={data.flags.portfolioSnapshotsEnabled} />
            <Flag label="Сверка" value={data.flags.reconciliationEnabled} />
            <Flag label="Swap" value={data.flags.swapEnabled} />
            <Flag label="Исполнение" value={data.flags.swapExecutionEnabled} />
            <Flag label="Kill switch" value={data.flags.swapKillSwitch} goodWhenTrue={false} />
            <Flag label="Swap reconciler" value={data.flags.swapReconcilerEnabled} />
            <Flag label="Reconciler dry-run" value={data.flags.swapReconcilerDryRun} />
            <Flag label="Repair worker" value={data.flags.swapRepairEnabled} />
            <Flag label="RPC BSC" value={data.flags.rpcConfigured.bsc} />
            <Flag label="RPC Ethereum" value={data.flags.rpcConfigured.ethereum} />
          </div>
        </Card>

        <Card>
          <CardTitle hint="Как часто запускаются фоновые процессы.">Интервалы</CardTitle>
          <div className="mt-3 space-y-1 text-sm text-zinc-700">
            <div className="flex justify-between gap-3">
              <span>Котировки</span>
              <span className="font-mono">{data.intervals.marketQuoteSeconds} с</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>CoinGecko</span>
              <span className="font-mono">{data.intervals.marketQuoteCoinGeckoSeconds} с</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Роботы</span>
              <span className="font-mono">{data.intervals.botRunnerSeconds} с</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Снимки</span>
              <span className="font-mono">{data.intervals.portfolioSnapshotSeconds} с</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Индексер</span>
              <span className="font-mono">{data.intervals.reconciliationIndexSeconds} с</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Swap tracker</span>
              <span className="font-mono">{data.intervals.swapTrackSeconds} с</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Swap reconciler</span>
              <span className="font-mono">{data.intervals.swapReconcilerSeconds} с</span>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardTitle>Котировки по источникам</CardTitle>
        <CardDescription>
          {count(data.quotes.missing)} без котировки · {count(data.quotes.stale15m)} старше 15 минут
        </CardDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(data.quotes.bySource).length === 0 ? (
            <span className="text-sm text-zinc-500">Источников пока нет.</span>
          ) : (
            Object.entries(data.quotes.bySource).map(([source, value]) => (
              <Badge key={source} tone="info">
                {source}: {count(value)}
              </Badge>
            ))
          )}
        </div>
      </Card>

      <Card>
        <CardTitle hint="Запросы за последние 24 часа.">Внешние провайдеры</CardTitle>
        {data.externalApis.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">Запросов не было.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Провайдер</th>
                  <th className="py-2 pr-3 text-right font-medium">Запросы</th>
                  <th className="py-2 pr-3 text-right font-medium">Ошибки</th>
                  <th className="py-2 pr-3 text-right font-medium">Доля</th>
                  <th className="py-2 pr-3 text-right font-medium">p95</th>
                  <th className="py-2 text-right font-medium">Последний</th>
                </tr>
              </thead>
              <tbody>
                {data.externalApis.map((api) => (
                  <tr key={api.provider} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs text-zinc-700">{api.provider}</td>
                    <td className="py-2 pr-3 text-right font-mono">{count(api.calls24h)}</td>
                    <td className="py-2 pr-3 text-right font-mono">{count(api.errors24h)}</td>
                    <td className="py-2 pr-3 text-right font-mono">{api.errorRatePct}%</td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {api.p95LatencyMs === null ? '—' : `${api.p95LatencyMs} мс`}
                    </td>
                    <td className="py-2 text-right text-xs text-zinc-500">
                      {api.lastCallAt ? formatDateTime(api.lastCallAt) : '—'}
                      {api.lastStatus ? ` · ${api.lastStatus}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle hint="Watch-only адреса и последние проиндексированные блоки.">
          Индексер
        </CardTitle>
        {data.indexer.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">Адресов для индексации нет.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Сеть</th>
                  <th className="py-2 pr-3 text-right font-medium">Адреса</th>
                  <th className="py-2 pr-3 text-right font-medium">Блок</th>
                  <th className="py-2 pr-3 text-right font-medium">Переводы</th>
                  <th className="py-2 text-right font-medium">Обновлено</th>
                </tr>
              </thead>
              <tbody>
                {data.indexer.map((row) => (
                  <tr key={row.chain} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs text-zinc-700">{row.chain}</td>
                    <td className="py-2 pr-3 text-right font-mono">{count(row.addresses)}</td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {row.lastIndexedBlock ?? '—'}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">{count(row.transfers)}</td>
                    <td className="py-2 text-right text-xs text-zinc-500">
                      {row.lastIndexedAt ? formatDateTime(row.lastIndexedAt) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle>Сверка</CardTitle>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={reconTone}>{data.reconciliation.lastStatus ?? 'Нет запусков'}</Badge>
          <span className="text-zinc-500">
            {data.reconciliation.lastRunAt
              ? formatDateTime(data.reconciliation.lastRunAt)
              : 'Сверка ещё не запускалась'}
          </span>
          {data.reconciliation.issues > 0 ? (
            <Badge tone="warning">Расхождений: {data.reconciliation.issues}</Badge>
          ) : null}
          {data.reconciliation.lastError ? (
            <span className="text-red-700">{data.reconciliation.lastError}</span>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardTitle>Предупреждения</CardTitle>
        {data.warnings.length === 0 ? (
          <p className="mt-3 text-sm text-emerald-700">Критических предупреждений нет.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {data.warnings.map((warning) => (
              <div
                key={warning.code}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 p-2 text-sm"
              >
                <Badge tone={severityTone(warning.severity)}>{warning.severity}</Badge>
                <span className="text-zinc-700">{warning.message}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Flag({
  label,
  value,
  goodWhenTrue = true,
}: {
  label: string;
  value: boolean;
  goodWhenTrue?: boolean;
}) {
  const ok = goodWhenTrue ? value : !value;
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-2 py-1.5">
      <span className="text-zinc-600">{label}</span>
      <Badge tone={ok ? 'success' : 'warning'}>{value ? 'ON' : 'OFF'}</Badge>
    </div>
  );
}
