import { NavIcon } from '@/components/nav-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { FilterTabs } from '@/components/ui/filter-tabs';
import {
  ArchiveIcon,
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DataIcon,
  DocumentIcon,
  FolderDownIcon,
  FolderIcon,
  NotebookIcon,
  PencilIcon,
  RefreshIcon,
  StopIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatDateTime,
  formatPct,
  formatRatio,
  formatSignedUsd,
  formatTokenAmountCompact,
  formatUsd,
} from '@/lib/format';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
import type {
  BotStrategyTemplate,
  SandboxReplayDetail,
  SandboxReplayReportResponse,
  SandboxReplayStatus,
  SandboxReplayVerdict,
  SandboxReportCounterfactual,
  SandboxReportIntent,
  SandboxReportTrade,
  SandboxRunReport,
} from '@nexter/contracts';
import { downloadSandboxReplayReport, saveSandboxReplayReportToFiles } from './sandbox-api';
import {
  useArchiveSandboxReplay,
  useCancelSandboxReplay,
  useSandboxReplay,
  useSandboxReplayReport,
  useSandboxStrategies,
  useUpdateSandboxReplay,
} from './sandbox-hooks';
import {
  sandboxIntentSideLabels,
  sandboxIntentStatusLabels,
  sandboxIntentStatusTones,
  sandboxStrategyLabel,
} from './sandbox-labels';
import {
  sandboxReplayCanArchive,
  sandboxReplayCanCancel,
  sandboxReplayCounterfactualOutcomeLabels,
  sandboxReplayCounterfactualOutcomeTones,
  sandboxReplayDownloadError,
  sandboxReplayElapsedLabel,
  sandboxReplayPeriodLabel,
  sandboxReplayStatusLabels,
  sandboxReplayStatusTones,
  sandboxReplayTokenSymbols,
  sandboxReplayWindowLabel,
} from './sandbox-replay-helpers';
import { formatSandboxReportTimestamp, sandboxReportPrice } from './sandbox-report-helpers';
import { SandboxV2ActionChart } from './sandbox-v2-chart';
import {
  sandboxV2ExitReasonLabel,
  sandboxV2ReportSections,
  sandboxV2StrategyParamEntries,
  sandboxV2VerdictLabels,
  sandboxV2VerdictTones,
  type SandboxV2ReportSection,
} from './sandbox-v2-helpers';
import {
  SandboxV2EquityChart,
  SandboxV2Notice,
  SandboxV2StateIcon,
  SandboxV2TokenMonogram,
} from './sandbox-v2-ui';

const EMPTY_TEMPLATES: BotStrategyTemplate[] = [];

function strategyNameFor(key: string, templates: readonly BotStrategyTemplate[]): string {
  return templates.find((template) => template.key === key)?.name ?? sandboxStrategyLabel(key);
}

function tokenSymbolFor(tokenId: string, symbolByKey: ReadonlyMap<string, string>): string {
  return symbolByKey.get(tokenId) ?? tokenId;
}

function valueToneClass(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric === 0) return '';
  return numeric > 0 ? 'is-pos' : 'is-neg';
}

function stateTitle(status: SandboxReplayStatus): string {
  if (status === 'queued') return 'Прогон ждёт свободный worker';
  if (status === 'running') return 'Идёт расчёт на сохранённых свечах 1h';
  if (status === 'failed') return 'Прогон завершился ошибкой';
  if (status === 'cancelled') return 'Прогон отменён';
  return 'Прогон завершён';
}

function ReplayStateCard({
  replay,
  symbolByKey,
}: {
  replay: SandboxReplayDetail;
  symbolByKey: ReadonlyMap<string, string>;
}) {
  const active = replay.status === 'queued' || replay.status === 'running';
  const tone =
    replay.status === 'failed' ? 'danger' : replay.status === 'cancelled' ? 'neutral' : 'sky';
  return (
    <Card className={`sandbox-v2-state-card is-${tone}`}>
      <div className="sandbox-v2-state-card-head">
        <SandboxV2StateIcon status={replay.status} />
        <div className="sandbox-v2-state-card-copy">
          <div className="sandbox-v2-state-card-title-line">
            <Badge tone={sandboxReplayStatusTones[replay.status]}>
              {sandboxReplayStatusLabels[replay.status]}
            </Badge>
            <h3>{stateTitle(replay.status)}</h3>
          </div>
          <p>
            {replay.status === 'queued'
              ? 'Отчёт появится автоматически после запуска. Можно отменить прогон, пока он в очереди.'
              : replay.status === 'running'
                ? 'Прогресс по барам недоступен до завершения. Отчёт появится автоматически.'
                : replay.status === 'failed'
                  ? 'Отчёт не сформирован. Обновите данные токенов и запустите новый прогон.'
                  : 'Прогон отменён владельцем до запуска. Отчёт и снимок данных не создавались.'}
          </p>
        </div>
      </div>
      {replay.status === 'failed' ? (
        <p className="sandbox-v2-state-error">
          {replay.error ?? 'Сервер не сохранил текст ошибки.'}
        </p>
      ) : null}
      <dl className="sandbox-v2-state-meta">
        <div>
          <dt>Поставлен</dt>
          <dd>{formatDateTime(replay.queuedAt)}</dd>
        </div>
        <div>
          <dt>Начат</dt>
          <dd>{formatDateTime(replay.startedAt)}</dd>
        </div>
        <div>
          <dt>Длительность</dt>
          <dd>
            {sandboxReplayElapsedLabel({
              queuedAt: replay.queuedAt,
              startedAt: replay.startedAt,
              finishedAt: replay.finishedAt,
              nowMs: Date.now(),
            })}
          </dd>
        </div>
        <div>
          <dt>Токены</dt>
          <dd>{sandboxReplayTokenSymbols(replay.tokenKeys, symbolByKey)}</dd>
        </div>
      </dl>
      {active ? (
        <div className="sandbox-v2-state-progress" aria-hidden="true">
          <i className={replay.status === 'running' ? 'is-running' : 'is-queued'} />
        </div>
      ) : null}
    </Card>
  );
}

function SandboxV2NoteDrawer({
  replay,
  strategyName,
  onClose,
  onSaved,
}: {
  replay: SandboxReplayDetail;
  strategyName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const updateReplay = useUpdateSandboxReplay();
  const [name, setName] = useState(replay.name);
  const [verdict, setVerdict] = useState<SandboxReplayVerdict>(replay.verdict);
  const [notes, setNotes] = useState(replay.notes ?? '');
  const [favorite, setFavorite] = useState(replay.favorite);
  const [error, setError] = useState<string | null>(null);

  async function save(): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Укажите название прогона.');
      return;
    }
    if (trimmed.length > 80) {
      setError('Название прогона не длиннее 80 символов.');
      return;
    }
    if (notes.length > 2000) {
      setError('Заметка не длиннее 2000 символов.');
      return;
    }
    setError(null);
    try {
      await updateReplay.mutateAsync({
        id: replay.id,
        body: {
          name: trimmed,
          verdict,
          notes: notes.trim() ? notes.trim() : null,
          favorite,
        },
      });
      onSaved();
    } catch (cause) {
      setError(toRussianError(cause, 'Не удалось сохранить заметку и вердикт'));
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Заметка и вердикт"
      description={`${replay.name} · ${strategyName} · ${sandboxReplayPeriodLabel(replay.periodDays)}`}
      size="lg"
      panelClassName="sandbox-v2-note-drawer"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={updateReplay.isPending}>
            Отмена
          </Button>
          <Button onClick={() => void save()} disabled={updateReplay.isPending}>
            {updateReplay.isPending ? 'Сохраняю…' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <div className="sandbox-v2-drawer-form">
        <div className="sandbox-v2-verdict-block">
          <div className="sandbox-v2-note-drawer-row">
            <span className="sandbox-v2-field-label">Вердикт эксперимента</span>
            <span className="sandbox-v2-favorite-switch">
              <Switch checked={favorite} onChange={setFavorite} label="В избранном" />
              <span>В избранном</span>
            </span>
          </div>
          <SegmentedControl
            value={verdict}
            onChange={setVerdict}
            ariaLabel="Вердикт эксперимента"
            stretch
            className="sandbox-v2-verdict-segmented"
            options={(Object.keys(sandboxV2VerdictLabels) as SandboxReplayVerdict[]).map(
              (value) => ({
                value,
                label: sandboxV2VerdictLabels[value],
                ...(value === 'rejected' ? { tone: 'danger' as const } : {}),
              }),
            )}
          />
        </div>

        <label className="sandbox-v2-field">
          <span className="sandbox-v2-field-label">Название</span>
          <Input
            aria-label="Название прогона"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <label className="sandbox-v2-field">
          <span className="sandbox-v2-field-label">
            Заметка <small>до 2000 символов · не влияет на расчёт</small>
          </span>
          <Textarea
            aria-label="Заметка"
            rows={8}
            maxLength={2000}
            value={notes}
            placeholder="Что показал эксперимент? Какие условия стоит проверить дальше?"
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        <p className="sandbox-v2-help">
          Вердикт и заметка сохраняются отдельно от отчёта и не меняют отчёт, снимок свечей или
          хеши.
        </p>
        {error ? <SandboxV2Notice tone="danger">{error}</SandboxV2Notice> : null}
      </div>
    </Drawer>
  );
}

function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="sandbox-v2-table-wrap">{children}</div>;
}

function ReportOverview({
  replay,
  response,
  templates,
  symbolByKey,
  onEditNote,
}: {
  replay: SandboxReplayDetail;
  response: SandboxReplayReportResponse;
  templates: readonly BotStrategyTemplate[];
  symbolByKey: ReadonlyMap<string, string>;
  onEditNote: () => void;
}) {
  const { report } = response;
  const metrics = report.metrics;
  const positive = Number(metrics.totalReturnPct) >= 0;
  const plUsd = new Decimal(metrics.finalEquityUsd).minus(metrics.initialCapitalUsd).toFixed(2);
  const winRate =
    metrics.winRatePct === null ? '—' : formatPct(metrics.winRatePct).replace(/^\+/, '');
  const timeInMarket = formatPct(metrics.timeInMarketPct).replace(/^\+/, '');
  const averageExposure = formatPct(metrics.averageExposurePct).replace(/^\+/, '');
  const noteText = replay.notes?.trim();

  return (
    <div className="sandbox-v2-overview">
      <section className="sandbox-v2-overview-hero">
        <div className="sandbox-v2-hero-summary">
          <span className="sandbox-v2-eyebrow">Доходность к начальному капиталу</span>
          <div className={`sandbox-v2-overview-return ${positive ? 'is-pos' : 'is-neg'}`}>
            {formatPct(metrics.totalReturnPct)}
          </div>
          <div className="sandbox-v2-hero-facts">
            <span>
              Капитал <b>{formatUsd(metrics.finalEquityUsd)}</b>
            </span>
            <span>
              PL <b className={valueToneClass(plUsd)}>{formatSignedUsd(plUsd)}</b>
            </span>
            <span>
              Старт <b>{formatUsd(metrics.initialCapitalUsd)}</b>
            </span>
          </div>
          <div className="sandbox-v2-badges">
            <Badge tone={sandboxV2VerdictTones[replay.verdict]}>
              {sandboxV2VerdictLabels[replay.verdict]}
            </Badge>
            <Badge tone={report.reconciliationOk ? 'success' : 'danger'}>
              {report.reconciliationOk ? 'Сверка пройдена' : 'Сверка не пройдена'}
            </Badge>
            <Badge tone="info">{response.executionMode}</Badge>
          </div>
        </div>
        <div className="sandbox-v2-overview-hero-chart">
          <div className="sandbox-v2-overview-chart-head">
            <div>
              <b>Кривая капитала</b>
              <span className="sandbox-v2-help">
                {report.period.bars} баров · 1h · {sandboxReplayPeriodLabel(replay.periodDays)}
              </span>
            </div>
            <Badge tone="neutral">{formatUsd(metrics.finalEquityUsd)}</Badge>
          </div>
          <SandboxV2EquityChart
            points={report.equityCurve}
            positive={positive}
            label="Кривая капитала прогона"
          />
          <div className="sandbox-v2-chart-axis">
            <span>{formatDate(replay.fromTime)}</span>
            <span>Старт {formatUsd(metrics.initialCapitalUsd)}</span>
            <span>{formatDate(replay.toTime)}</span>
          </div>
        </div>
      </section>

      <Card className="sandbox-v2-metrics-panel" aria-label="Показатели прогона">
        <div className="sandbox-v2-metrics-head">
          <div>
            <h3>Показатели прогона</h3>
            <p>Доходность, риск и издержки</p>
          </div>
          <Badge tone="neutral">{sandboxReplayPeriodLabel(replay.periodDays)} · 1h</Badge>
        </div>
        <div className="sandbox-v2-metrics-primary">
          <div className="sandbox-v2-metric-main">
            <span className="sandbox-v2-metric-label">Итоговый капитал</span>
            <b className="sandbox-v2-metric-value">{formatUsd(metrics.finalEquityUsd)}</b>
            <span className="sandbox-v2-metric-sub">
              Свободно {formatUsd(metrics.finalCashUsd)}
            </span>
          </div>
          <div className="sandbox-v2-metric-main">
            <span className="sandbox-v2-metric-label">Доходность</span>
            <b className={`sandbox-v2-metric-value ${valueToneClass(metrics.totalReturnPct)}`}>
              {formatPct(metrics.totalReturnPct)}
            </b>
            <span className="sandbox-v2-metric-sub">К начальному капиталу</span>
          </div>
          <div className="sandbox-v2-metric-main">
            <span className="sandbox-v2-metric-label">Макс. просадка</span>
            <b className="sandbox-v2-metric-value is-neg">
              {formatPct(metrics.maxDrawdownPct).replace(/^[-+]/, '')}
            </b>
            <span className="sandbox-v2-metric-sub">От пика капитала</span>
          </div>
          <div className="sandbox-v2-metric-main">
            <span className="sandbox-v2-metric-label">Profit factor</span>
            <b className="sandbox-v2-metric-value">{formatRatio(metrics.profitFactor)}</b>
            <span className="sandbox-v2-metric-sub">Доход / убыток</span>
          </div>
        </div>
        <div className="sandbox-v2-metrics-secondary">
          <div className="sandbox-v2-metric-mini">
            <div className="sandbox-v2-metric-mini-line">
              <span>Win rate</span>
              <b>{winRate}</b>
            </div>
            <span className="sandbox-v2-metric-sub">
              {metrics.wins} прибыльных · {metrics.losses} убыточных
            </span>
          </div>
          <div className="sandbox-v2-metric-mini">
            <div className="sandbox-v2-metric-mini-line">
              <span>Сделки</span>
              <b>{metrics.tradeCount}</b>
            </div>
            <span className="sandbox-v2-metric-sub">
              {metrics.averageWinUsd !== null
                ? `Средний выигрыш ${formatUsd(metrics.averageWinUsd)}`
                : 'Закрытые и открытые'}
            </span>
          </div>
          <div className="sandbox-v2-metric-mini">
            <div className="sandbox-v2-metric-mini-line">
              <span>Комиссии</span>
              <b>{formatUsd(metrics.feesPaidUsd)}</b>
            </div>
            <span className="sandbox-v2-metric-sub">Бумажные издержки</span>
          </div>
          <div className="sandbox-v2-metric-mini">
            <div className="sandbox-v2-metric-mini-line">
              <span>Время в рынке</span>
              <b>{timeInMarket}</b>
            </div>
            <span className="sandbox-v2-metric-sub">Средняя экспозиция {averageExposure}</span>
          </div>
        </div>
      </Card>

      <div className="sandbox-v2-two-col">
        <Card className="sandbox-v2-panel">
          <div className="sandbox-v2-panel-head compact">
            <div className="sandbox-v2-panel-title-row">
              <span className="sandbox-v2-panel-glyph is-primary">
                <NavIcon name="portfolio" />
              </span>
              <div>
                <h3>По токенам</h3>
                <p>Вклад каждого актива в результат</p>
              </div>
            </div>
          </div>
          {report.metrics.perToken.length === 0 ? (
            <p className="sandbox-v2-help">Нет закрытых сделок для разбивки.</p>
          ) : (
            <TableWrap>
              <table className="sandbox-v2-table">
                <thead>
                  <tr>
                    <th>Токен</th>
                    <th className="num">Сделки</th>
                    <th className="num">W / L</th>
                    <th className="num">Win rate</th>
                    <th className="num">PL</th>
                  </tr>
                </thead>
                <tbody>
                  {report.metrics.perToken.map((row) => (
                    <tr key={row.tokenId}>
                      <td>
                        <span className="sandbox-v2-table-token">
                          <SandboxV2TokenMonogram
                            symbol={tokenSymbolFor(row.tokenId, symbolByKey)}
                            size="sm"
                          />
                          <b>{tokenSymbolFor(row.tokenId, symbolByKey)}</b>
                        </span>
                      </td>
                      <td className="num">{row.tradeCount}</td>
                      <td className="num">
                        {row.wins} / {row.losses}
                      </td>
                      <td className="num">
                        {row.winRatePct === null
                          ? '—'
                          : formatPct(row.winRatePct).replace(/^\+/, '')}
                      </td>
                      <td className={`num ${valueToneClass(row.realizedPnlUsd)}`}>
                        {formatUsd(row.realizedPnlUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>

        <Card className="sandbox-v2-panel">
          <div className="sandbox-v2-panel-head compact">
            <div className="sandbox-v2-panel-title-row">
              <span className="sandbox-v2-panel-glyph is-success">
                <NavIcon name="testing" />
              </span>
              <div>
                <h3>По стратегии</h3>
                <p>Один прогон — одна замороженная стратегия</p>
              </div>
            </div>
            {replay.strategyKey ? (
              <Badge tone="info">{strategyNameFor(replay.strategyKey, templates)}</Badge>
            ) : null}
          </div>
          {report.metrics.perStrategy.length === 0 ? (
            <p className="sandbox-v2-help">Нет закрытых сделок для разбивки.</p>
          ) : (
            <TableWrap>
              <table className="sandbox-v2-table">
                <thead>
                  <tr>
                    <th>Стратегия</th>
                    <th className="num">Сделки</th>
                    <th className="num">W / L</th>
                    <th className="num">Win rate</th>
                    <th className="num">PL</th>
                  </tr>
                </thead>
                <tbody>
                  {report.metrics.perStrategy.map((row) => (
                    <tr key={row.strategyKey}>
                      <td>
                        <b>{strategyNameFor(row.strategyKey, templates)}</b>
                      </td>
                      <td className="num">{row.tradeCount}</td>
                      <td className="num">
                        {row.wins} / {row.losses}
                      </td>
                      <td className="num">
                        {row.winRatePct === null
                          ? '—'
                          : formatPct(row.winRatePct).replace(/^\+/, '')}
                      </td>
                      <td className={`num ${valueToneClass(row.realizedPnlUsd)}`}>
                        {formatUsd(row.realizedPnlUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
          {replay.strategyKey ? (
            <div className="sandbox-v2-param-chips sandbox-v2-param-chips--inline">
              {sandboxV2StrategyParamEntries(
                templates.find((template) => template.key === replay.strategyKey),
                replay.strategyParams,
              ).map((entry) => (
                <span key={entry.key} className="sandbox-v2-param-chip">
                  <small>{entry.label}</small>
                  {entry.value}
                </span>
              ))}
            </div>
          ) : null}
        </Card>
      </div>

      <Card className="sandbox-v2-panel sandbox-v2-note-summary">
        <div className="sandbox-v2-card-head-row">
          <div className="sandbox-v2-panel-title-row">
            <span className="sandbox-v2-panel-glyph is-primary">
              <NavIcon name="notes" />
            </span>
            <div>
              <h3 className="sandbox-v2-card-title">Заметка и вердикт</h3>
              <p className="sandbox-v2-card-sub">
                Личная интерпретация результата; не влияет на расчёт
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={onEditNote}>
            <PencilIcon className="h-4 w-4" />
            Редактировать
          </Button>
        </div>
        <div className="sandbox-v2-badges">
          <Badge tone={sandboxV2VerdictTones[replay.verdict]}>
            {sandboxV2VerdictLabels[replay.verdict]}
          </Badge>
          {replay.favorite ? <Badge tone="info">★ В избранном</Badge> : null}
          <Badge tone="neutral">seed {replay.seed}</Badge>
          <Badge tone="neutral">{replay.eventCount ?? report.eventCount} событий</Badge>
        </div>
        <p className={`sandbox-v2-note-text ${noteText ? '' : 'is-empty'}`}>
          {noteText ||
            'Заметка не добавлена. Зафиксируйте выводы эксперимента после просмотра отчёта.'}
        </p>
      </Card>
    </div>
  );
}

function ReportPositions({
  report,
  symbolByKey,
  templates,
}: {
  report: SandboxRunReport;
  symbolByKey: ReadonlyMap<string, string>;
  templates: readonly BotStrategyTemplate[];
}) {
  return (
    <Card className="sandbox-v2-panel">
      <div className="sandbox-v2-panel-head compact">
        <div>
          <h3>Открытые позиции</h3>
          <p>Позиции на конец окна оценки</p>
        </div>
        <Badge tone="neutral">{report.positions.length}</Badge>
      </div>
      {report.positions.length === 0 ? (
        <p className="sandbox-v2-help">Открытых позиций на конец окна нет.</p>
      ) : (
        <TableWrap>
          <table className="sandbox-v2-table">
            <thead>
              <tr>
                <th>Токен</th>
                <th>Стратегия</th>
                <th className="num">Кол-во</th>
                <th className="num">Средняя цена</th>
                <th className="num">Рыночная цена</th>
                <th className="num">Стоимость</th>
                <th>Открыта</th>
                <th>Стоп / тейк</th>
              </tr>
            </thead>
            <tbody>
              {report.positions.map((position, index) => (
                <tr key={`${position.tokenId}-${position.openedAt}-${index}`}>
                  <td>
                    <b>{tokenSymbolFor(position.tokenId, symbolByKey)}</b>
                  </td>
                  <td>{strategyNameFor(position.strategyKey, templates)}</td>
                  <td className="num">{formatTokenAmountCompact(position.amount)}</td>
                  <td className="num">{sandboxReportPrice(position.avgCostUsd)}</td>
                  <td className="num">{sandboxReportPrice(position.marketPriceUsd)}</td>
                  <td className="num">{formatUsd(position.marketValueUsd)}</td>
                  <td>{formatSandboxReportTimestamp(position.openedAt)}</td>
                  <td>
                    {position.stopLossPct === null && position.takeProfitPct === null
                      ? '—'
                      : `SL ${position.stopLossPct === null ? '—' : `${position.stopLossPct}%`} / TP ${position.takeProfitPct === null ? '—' : `${position.takeProfitPct}%`}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </Card>
  );
}

type TradesFilter = 'all' | 'wins' | 'losses' | 'open';
type TradesSort = 'new' | 'old' | 'pnl-desc' | 'pnl-asc';

const TRADE_FILTERS: ReadonlyArray<{ value: TradesFilter; label: string; testId: string }> = [
  { value: 'all', label: 'Все', testId: 'sandbox-v2-trades-filter-all' },
  { value: 'wins', label: 'Прибыльные', testId: 'sandbox-v2-trades-filter-wins' },
  { value: 'losses', label: 'Убыточные', testId: 'sandbox-v2-trades-filter-losses' },
  { value: 'open', label: 'Открытые', testId: 'sandbox-v2-trades-filter-open' },
];

function ReportTrades({
  trades,
  symbolByKey,
  templates,
}: {
  trades: readonly SandboxReportTrade[];
  symbolByKey: ReadonlyMap<string, string>;
  templates: readonly BotStrategyTemplate[];
}) {
  const [visible, setVisible] = useState(20);
  const [filter, setFilter] = useState<TradesFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<TradesSort>('new');

  const enriched = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let open = 0;
    let totalPnl = new Decimal(0);
    let totalFees = new Decimal(0);
    const rows = trades.map((trade) => {
      const pnl = new Decimal(trade.realizedPnlUsd);
      const cost = new Decimal(trade.entryCostBasisUsd);
      if (pnl.greaterThan(0)) wins += 1;
      else if (pnl.lessThan(0)) losses += 1;
      if (trade.status === 'open') open += 1;
      totalPnl = totalPnl.plus(pnl);
      totalFees = totalFees.plus(trade.entryFeeUsd).plus(trade.exitFeeUsd);
      const returnPct = cost.greaterThan(0) ? pnl.div(cost).mul(100) : null;
      return {
        trade,
        pnl,
        returnPctLabel: returnPct === null ? null : formatPct(returnPct.toFixed(2)),
        symbol: tokenSymbolFor(trade.tokenId, symbolByKey),
        strategy: strategyNameFor(trade.strategyKey, templates),
        reasonLabel: sandboxV2ExitReasonLabel(trade.exitReasonCode),
      };
    });
    return {
      rows,
      wins,
      losses,
      open,
      totalPnl: totalPnl.toFixed(2),
      totalFees: totalFees.toFixed(2),
    };
  }, [trades, symbolByKey, templates]);

  const counts: Record<TradesFilter, number> = {
    all: enriched.rows.length,
    wins: enriched.wins,
    losses: enriched.losses,
    open: enriched.open,
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = enriched.rows.filter((row) => {
      if (filter === 'wins' && !row.pnl.greaterThan(0)) return false;
      if (filter === 'losses' && !row.pnl.lessThan(0)) return false;
      if (filter === 'open' && row.trade.status !== 'open') return false;
      if (!query) return true;
      return [
        row.symbol,
        row.strategy,
        row.reasonLabel,
        row.trade.exitReasonCode ?? '',
        row.trade.tradeId,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    const tradeTime = (trade: SandboxReportTrade): number => trade.exitAt ?? trade.entryAt;
    return [...list].sort((a, b) => {
      if (sort === 'pnl-desc') {
        return b.pnl.comparedTo(a.pnl) || tradeTime(b.trade) - tradeTime(a.trade);
      }
      if (sort === 'pnl-asc') {
        return a.pnl.comparedTo(b.pnl) || tradeTime(b.trade) - tradeTime(a.trade);
      }
      return sort === 'old'
        ? tradeTime(a.trade) - tradeTime(b.trade)
        : tradeTime(b.trade) - tradeTime(a.trade);
    });
  }, [enriched.rows, filter, search, sort]);

  function changeFilter(next: TradesFilter): void {
    setFilter(next);
    setVisible(20);
  }

  function changeSearch(next: string): void {
    setSearch(next);
    setVisible(20);
  }

  function changeSort(next: TradesSort): void {
    setSort(next);
    setVisible(20);
  }

  function resetFilters(): void {
    setFilter('all');
    setSearch('');
    setSort('new');
    setVisible(20);
  }

  const shown = filtered.slice(0, visible);

  return (
    <Card className="sandbox-v2-panel sandbox-v2-trades-panel">
      <div className="sandbox-v2-panel-head compact">
        <div className="sandbox-v2-panel-title-row">
          <span className="sandbox-v2-panel-glyph is-primary">
            <NavIcon name="operations" />
          </span>
          <div>
            <h3>Сделки прогона</h3>
            <p>Вход, выход, издержки и причина выхода</p>
          </div>
        </div>
        <Badge tone="neutral">{trades.length}</Badge>
      </div>
      {enriched.rows.length === 0 ? (
        <p className="sandbox-v2-help">Сделок нет.</p>
      ) : (
        <>
          <div className="sandbox-v2-trades-summary">
            <span>
              <small>Всего сделок</small>
              <b>{enriched.rows.length}</b>
            </span>
            <span>
              <small>Прибыльных</small>
              <b className="is-pos">{enriched.wins}</b>
            </span>
            <span>
              <small>Убыточных</small>
              <b className="is-neg">{enriched.losses}</b>
            </span>
            <span>
              <small>Итог PL</small>
              <b className={valueToneClass(enriched.totalPnl)}>
                {formatSignedUsd(enriched.totalPnl)}
              </b>
            </span>
            <span>
              <small>Комиссии</small>
              <b>{formatUsd(enriched.totalFees)}</b>
            </span>
          </div>

          <div className="sandbox-v2-trades-toolbar">
            <FilterTabs
              value={filter}
              onChange={changeFilter}
              ariaLabel="Фильтр сделок"
              options={TRADE_FILTERS.map((item) => ({
                value: item.value,
                label: item.label,
                count: counts[item.value],
                testId: item.testId,
              }))}
            />
            <div className="sandbox-v2-trades-toolbar-right">
              <Input
                type="search"
                value={search}
                onChange={(event) => changeSearch(event.target.value)}
                placeholder="Поиск по токену, стратегии, причине"
                aria-label="Поиск сделок"
                className="sandbox-v2-search"
              />
              <Select
                aria-label="Сортировка сделок"
                className="sandbox-v2-sort"
                value={sort}
                onChange={(event) => changeSort(event.target.value as TradesSort)}
              >
                <option value="new">Сначала новые</option>
                <option value="old">Сначала старые</option>
                <option value="pnl-desc">PL: сначала прибыльные</option>
                <option value="pnl-asc">PL: сначала убыточные</option>
              </Select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="sandbox-v2-trades-empty">
              <CardTitle>Ничего не найдено</CardTitle>
              <p>Измените фильтр или поисковый запрос.</p>
              <Button variant="secondary" onClick={resetFilters}>
                Сбросить фильтры
              </Button>
            </div>
          ) : (
            <>
              <div className="sandbox-v2-trade-list">
                {shown.map((row) => {
                  const { trade } = row;
                  const tone = row.pnl.greaterThan(0)
                    ? 'is-pos'
                    : row.pnl.lessThan(0)
                      ? 'is-neg'
                      : 'is-flat';
                  const open = trade.status === 'open';
                  return (
                    <article
                      key={trade.tradeId}
                      className={`sandbox-v2-trade ${tone} ${open ? 'is-open' : ''}`}
                    >
                      <div className="sandbox-v2-trade-id">
                        <SandboxV2TokenMonogram symbol={row.symbol} size="md" />
                        <div className="sandbox-v2-trade-id-text">
                          <div className="sandbox-v2-trade-title-line">
                            <b className="sandbox-v2-trade-symbol">{row.symbol}</b>
                            <Badge tone={open ? 'info' : 'neutral'}>
                              {open ? 'Открыта' : 'Закрыта'}
                            </Badge>
                          </div>
                          <span className="sandbox-v2-trade-strategy">{row.strategy}</span>
                        </div>
                      </div>
                      <div className="sandbox-v2-trade-legs">
                        <div className="sandbox-v2-trade-leg">
                          <span className="sandbox-v2-trade-leg-label">Вход</span>
                          <b>{sandboxReportPrice(trade.entryPriceUsd)} $</b>
                          <small>{formatSandboxReportTimestamp(trade.entryAt)}</small>
                        </div>
                        <span className="sandbox-v2-trade-route" aria-hidden="true">
                          <ChevronRightIcon className="h-4 w-4" />
                        </span>
                        <div className="sandbox-v2-trade-leg">
                          <span className="sandbox-v2-trade-leg-label">Выход</span>
                          <b>
                            {trade.exitPriceUsd === null
                              ? '—'
                              : `${sandboxReportPrice(trade.exitPriceUsd)} $`}
                          </b>
                          <small>
                            {trade.exitAt === null
                              ? 'Позиция ещё открыта'
                              : formatSandboxReportTimestamp(trade.exitAt)}
                          </small>
                        </div>
                      </div>
                      <div className="sandbox-v2-trade-result">
                        <div className="sandbox-v2-trade-pl-line">
                          <span className="sandbox-v2-trade-leg-label">PL</span>
                          <b className="sandbox-v2-trade-pl">
                            {formatSignedUsd(trade.realizedPnlUsd)}
                          </b>
                          {row.returnPctLabel ? (
                            <span className="sandbox-v2-trade-return">{row.returnPctLabel}</span>
                          ) : null}
                        </div>
                        <div
                          className="sandbox-v2-trade-exit"
                          title={trade.exitReasonCode ?? undefined}
                        >
                          {trade.exitReasonCode === null ? (
                            <span>—</span>
                          ) : row.reasonLabel === trade.exitReasonCode ? (
                            <code>{trade.exitReasonCode}</code>
                          ) : (
                            <>
                              <span>{row.reasonLabel}</span>
                              <code>{trade.exitReasonCode}</code>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="sandbox-v2-show-more">
                <span className="sandbox-v2-show-more-hint">
                  Показано {Math.min(visible, filtered.length)} из {filtered.length}
                </span>
                {filtered.length > visible ? (
                  <Button variant="secondary" onClick={() => setVisible((current) => current + 20)}>
                    Ещё
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </>
      )}
    </Card>
  );
}

function ReportIntents({
  intents,
  symbolByKey,
  templates,
}: {
  intents: readonly SandboxReportIntent[];
  symbolByKey: ReadonlyMap<string, string>;
  templates: readonly BotStrategyTemplate[];
}) {
  const [visible, setVisible] = useState(20);
  return (
    <Card className="sandbox-v2-panel">
      <div className="sandbox-v2-panel-head compact">
        <div>
          <h3>Журнал интентов</h3>
          <p>Терминальные интенты прогона. Код причины объясняет решение стратегии или риска.</p>
        </div>
        <Badge tone="neutral">{intents.length}</Badge>
      </div>
      {intents.length === 0 ? (
        <p className="sandbox-v2-help">Интентов нет.</p>
      ) : (
        <>
          <TableWrap>
            <table className="sandbox-v2-table sandbox-v2-table--wide">
              <thead>
                <tr>
                  <th>Время решения</th>
                  <th>Токен</th>
                  <th>Действие</th>
                  <th>Статус</th>
                  <th>Стратегия</th>
                  <th className="num">Сумма</th>
                  <th className="num">Цена</th>
                  <th className="num">Комиссия</th>
                  <th>Причина</th>
                </tr>
              </thead>
              <tbody>
                {intents.slice(0, visible).map((intent) => (
                  <tr key={intent.intentId}>
                    <td>{formatSandboxReportTimestamp(intent.decisionTime)}</td>
                    <td>
                      <b>{tokenSymbolFor(intent.tokenId, symbolByKey)}</b>
                    </td>
                    <td>
                      <Badge tone={intent.side === 'buy' ? 'success' : 'info'}>
                        {sandboxIntentSideLabels[intent.side]}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={sandboxIntentStatusTones[intent.status]}>
                        {sandboxIntentStatusLabels[intent.status]}
                      </Badge>
                    </td>
                    <td>{strategyNameFor(intent.strategyKey, templates)}</td>
                    <td className="num">{formatUsd(intent.filledUsd)}</td>
                    <td className="num">{sandboxReportPrice(intent.priceUsd)}</td>
                    <td className="num">{formatUsd(intent.feeUsd)}</td>
                    <td className="wrap">
                      <code className="sandbox-v2-code">{intent.reasonCode}</code>
                      {intent.reasonText ? (
                        <span className="sandbox-v2-reason-text">{intent.reasonText}</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {intents.length > visible ? (
            <div className="sandbox-v2-show-more">
              <Button variant="secondary" onClick={() => setVisible((current) => current + 20)}>
                Ещё
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

function ReportCounterfactuals({
  counterfactuals,
  symbolByKey,
}: {
  counterfactuals: readonly SandboxReportCounterfactual[];
  symbolByKey: ReadonlyMap<string, string>;
}) {
  const [visible, setVisible] = useState(20);
  return (
    <Card className="sandbox-v2-panel">
      <div className="sandbox-v2-panel-head compact">
        <div>
          <h3>Контрфактические наблюдения</h3>
          <p>Ретроспектива (hindsight) и не использовалась в решениях прогона.</p>
        </div>
        <Badge tone="neutral">{counterfactuals.length}</Badge>
      </div>
      {counterfactuals.length === 0 ? (
        <p className="sandbox-v2-help">Контрфактических наблюдений нет.</p>
      ) : (
        <>
          <div className="sandbox-v2-counterfactual-list">
            {counterfactuals.slice(0, visible).map((counterfactual, index) => (
              <div
                key={`${counterfactual.tokenId}-${counterfactual.decisionTime}-${index}`}
                className="sandbox-v2-counterfactual"
              >
                <div className="sandbox-v2-counterfactual-head">
                  <Badge tone={sandboxReplayCounterfactualOutcomeTones[counterfactual.outcome]}>
                    {sandboxReplayCounterfactualOutcomeLabels[counterfactual.outcome]}
                  </Badge>
                  <b>{tokenSymbolFor(counterfactual.tokenId, symbolByKey)}</b>
                  <code className="sandbox-v2-code">{counterfactual.reasonCode}</code>
                  {counterfactual.returnPct !== null ? (
                    <span className={`sandbox-v2-mono ${valueToneClass(counterfactual.returnPct)}`}>
                      {formatPct(counterfactual.returnPct)}
                    </span>
                  ) : null}
                </div>
                <div className="sandbox-v2-counterfactual-meta">
                  <span>Решение: {formatSandboxReportTimestamp(counterfactual.decisionTime)}</span>
                  <span>
                    Вход: {formatSandboxReportTimestamp(counterfactual.entryAt)} · Выход:{' '}
                    {formatSandboxReportTimestamp(counterfactual.exitAt)}
                  </span>
                  <span>
                    Цена входа: {sandboxReportPrice(counterfactual.entryPriceUsd)} · выхода:{' '}
                    {sandboxReportPrice(counterfactual.exitPriceUsd)}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {counterfactuals.length > visible ? (
            <div className="sandbox-v2-show-more">
              <Button variant="secondary" onClick={() => setVisible((current) => current + 20)}>
                Ещё
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

function CopyableValue({ label, value }: { label: string; value: string }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  async function copy(): Promise<void> {
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(value);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      setCopyState('error');
      window.setTimeout(() => setCopyState('idle'), 1500);
    }
  }
  return (
    <span className="sandbox-v2-copyable">
      <code>{value}</code>
      <Button
        variant="ghost"
        className="p-0"
        aria-label={`Скопировать ${label}`}
        title={
          copyState === 'copied'
            ? 'Скопировано'
            : copyState === 'error'
              ? 'Не удалось скопировать'
              : 'Скопировать'
        }
        onClick={() => void copy()}
      >
        <CopyIcon className="h-3.5 w-3.5" />
      </Button>
    </span>
  );
}

function ReportConfig({
  replay,
  response,
  templates,
}: {
  replay: SandboxReplayDetail;
  response: SandboxReplayReportResponse;
  templates: readonly BotStrategyTemplate[];
}) {
  const { report, identity } = response;
  const template = templates.find((item) => item.key === replay.strategyKey);
  const paramEntries = sandboxV2StrategyParamEntries(template, replay.strategyParams);
  const fallbackParams =
    paramEntries.length > 0
      ? paramEntries
      : Object.entries(replay.strategyParams ?? {}).map(([key, value]) => ({
          key,
          label: key,
          value: String(value),
        }));
  const limits = [
    { label: 'Максимум позиций', value: String(replay.settings.maxPositions) },
    { label: 'Экспозиция на токен', value: `${replay.settings.maxTokenExposurePct}%` },
    { label: 'Резерв кэша', value: `${replay.settings.cashBufferPct}%` },
    { label: 'Минимальный ордер', value: `${replay.settings.minOrderUsd} USD` },
    { label: 'Лимит ликвидности', value: `${replay.paper.liquidityCapPct}%` },
    { label: 'Комиссия', value: `${replay.paper.feeBps} bps` },
    { label: 'Слиппедж', value: `${replay.paper.slippageBps} bps` },
    { label: 'Пауза после стопа', value: `${replay.paper.cooldownHoursAfterStop} ч` },
    { label: 'Ожидание ордера', value: `${replay.paper.maxPendingBars} бар.` },
  ];

  return (
    <div className="sandbox-v2-config-grid">
      <Card className="sandbox-v2-panel">
        <div className="sandbox-v2-panel-head compact">
          <div>
            <h3>Параметры стратегии</h3>
            <p>{template?.name ?? replay.strategyKey ?? 'Стратегия'}</p>
          </div>
          {replay.strategyVersion !== null ? (
            <Badge tone="neutral">v{replay.strategyVersion}</Badge>
          ) : null}
        </div>
        {fallbackParams.length === 0 ? (
          <p className="sandbox-v2-help">Параметры стратегии не сохранены.</p>
        ) : (
          <div className="sandbox-v2-param-chips">
            {fallbackParams.map((entry) => (
              <span key={entry.key} className="sandbox-v2-param-chip">
                <small>{entry.label}</small>
                {entry.value}
              </span>
            ))}
          </div>
        )}
      </Card>

      <Card className="sandbox-v2-panel">
        <div className="sandbox-v2-panel-head compact">
          <div>
            <h3>Лимиты и издержки</h3>
            <p>Замороженные настройки paper-движка</p>
          </div>
          <Badge tone="info">1h</Badge>
        </div>
        <dl className="sandbox-v2-config-list">
          {limits.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd className="sandbox-v2-mono">{item.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="sandbox-v2-panel sandbox-v2-config-wide">
        <div className="sandbox-v2-panel-head compact">
          <div>
            <h3>Конфигурация и идентичность</h3>
            <p>Хеши отчёта и снимка свечей для повторной проверки</p>
          </div>
          <Badge tone="info">{response.executionMode}</Badge>
        </div>
        <dl className="sandbox-v2-config-list sandbox-v2-config-list--identity">
          <div>
            <dt>Seed</dt>
            <dd className="sandbox-v2-mono">{replay.seed}</dd>
          </div>
          <div>
            <dt>Событий</dt>
            <dd className="sandbox-v2-mono">{replay.eventCount ?? report.eventCount}</dd>
          </div>
          <div>
            <dt>Config version</dt>
            <dd className="sandbox-v2-mono">{identity.configVersion}</dd>
          </div>
          <div>
            <dt>Settings version</dt>
            <dd className="sandbox-v2-mono">{identity.settingsVersion}</dd>
          </div>
          <div className="is-wide">
            <dt>Report hash</dt>
            <dd>
              <CopyableValue label="Report hash" value={identity.reportHash} />
            </dd>
          </div>
          <div className="is-wide">
            <dt>Event hash</dt>
            <dd>
              <CopyableValue label="Event hash" value={identity.eventHash} />
            </dd>
          </div>
          <div className="is-wide">
            <dt>Data snapshot</dt>
            <dd>
              <CopyableValue label="Data snapshot" value={identity.dataSnapshotId} />
            </dd>
          </div>
          <div className="is-wide">
            <dt>Candle snapshot hash</dt>
            <dd>
              <CopyableValue label="Candle snapshot hash" value={identity.candleSnapshotHash} />
            </dd>
          </div>
        </dl>
        {response.notes.length > 0 ? (
          <ul className="sandbox-v2-config-notes">
            {response.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}

export function SandboxV2Report({
  replayId,
  symbolByKey = new Map<string, string>(),
  onBack,
  onRepeat,
  notice: pageNotice = null,
  onDismissNotice,
  initialSection = 'overview',
}: {
  replayId: string;
  symbolByKey?: ReadonlyMap<string, string>;
  onBack: () => void;
  onRepeat?: (replay: SandboxReplayDetail) => void;
  notice?: string | null;
  onDismissNotice?: () => void;
  initialSection?: SandboxV2ReportSection;
}) {
  const confirm = useConfirm();
  const replay = useSandboxReplay(replayId);
  const completed = replay.data?.status === 'completed';
  const report = useSandboxReplayReport(replayId, completed);
  const strategies = useSandboxStrategies();
  const updateReplay = useUpdateSandboxReplay();
  const cancelReplay = useCancelSandboxReplay();
  const archiveReplay = useArchiveSandboxReplay();

  const [section, setSection] = useState<SandboxV2ReportSection>(initialSection);
  const [noteOpen, setNoteOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloadPending, setDownloadPending] = useState<'json' | 'pdf' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadFailedFormat, setDownloadFailedFormat] = useState<'json' | 'pdf' | null>(null);
  const [savePending, setSavePending] = useState<'json' | 'pdf' | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveFailedFormat, setSaveFailedFormat] = useState<'json' | 'pdf' | null>(null);

  useAutoDismissNotice(actionNotice, () => setActionNotice(null), 8000);
  useAutoDismissNotice(saveNotice, () => setSaveNotice(null), 8000);

  const templates = strategies.data?.data ?? EMPTY_TEMPLATES;

  if (replay.isPending) {
    return (
      <div className="sandbox-v2 sandbox-v2--report">
        <LoadingRows rows={6} />
      </div>
    );
  }

  if (replay.isError || !replay.data) {
    return (
      <div className="sandbox-v2 sandbox-v2--report">
        <div className="sandbox-v2-report-bar">
          <Button variant="ghost" className="sandbox-v2-back-btn" onClick={onBack}>
            <ChevronLeftIcon className="h-4 w-4" />
            Журнал
          </Button>
        </div>
        <ErrorState
          message={toRussianError(replay.error, 'Не удалось загрузить прогон песочницы')}
          onRetry={() => void replay.refetch()}
        />
      </div>
    );
  }

  const data = replay.data;
  const strategyName = data.strategyKey ? strategyNameFor(data.strategyKey, templates) : '—';
  const canCancel = sandboxReplayCanCancel(data);
  const canArchive = sandboxReplayCanArchive(data);
  const canRepeat = Boolean(
    onRepeat && data.strategyKey && data.status !== 'queued' && data.status !== 'running',
  );
  const reportData = completed ? report.data : undefined;
  const counts: Partial<Record<SandboxV2ReportSection, number>> = reportData
    ? {
        positions: reportData.report.positions.length,
        trades: reportData.report.trades.length,
        intents: reportData.report.intentJournal.length,
        counterfactuals: reportData.report.counterfactuals.length,
      }
    : {};

  function toggleFavorite(): void {
    if (!data) return;
    setActionError(null);
    setActionNotice(null);
    updateReplay.mutate(
      { id: data.id, body: { favorite: !data.favorite } },
      {
        onError: (error) => setActionError(toRussianError(error, 'Не удалось обновить избранное')),
      },
    );
  }

  async function cancel(): Promise<void> {
    if (!data) return;
    const accepted = await confirm({
      title: 'Отменить прогон?',
      description: `«${data.name}» ещё в очереди. Отмена освободит место для нового прогона, отчёт создан не будет.`,
      confirmLabel: 'Отменить прогон',
      cancelLabel: 'Оставить',
      variant: 'danger',
    });
    if (!accepted) return;
    setActionError(null);
    setActionNotice(null);
    try {
      await cancelReplay.mutateAsync(data.id);
      setActionNotice('Прогон отменён.');
    } catch (error) {
      setActionError(toRussianError(error, 'Не удалось отменить прогон'));
    }
  }

  async function archive(): Promise<void> {
    if (!data) return;
    const accepted = await confirm({
      title: 'Отправить прогон в архив?',
      description:
        'Прогон скроется из истории. Отчёт, снимок свечей и идентичность сохранятся и останутся доступными.',
      confirmLabel: 'В архив',
      cancelLabel: 'Отмена',
      variant: 'danger',
    });
    if (!accepted) return;
    setActionError(null);
    setActionNotice(null);
    try {
      await archiveReplay.mutateAsync(data.id);
      setActionNotice('Прогон отправлен в архив.');
    } catch (error) {
      setActionError(toRussianError(error, 'Не удалось архивировать прогон'));
    }
  }

  async function download(format: 'json' | 'pdf'): Promise<void> {
    if (!data) return;
    setDownloadPending(format);
    setDownloadError(null);
    setDownloadFailedFormat(null);
    setSaveError(null);
    setSaveFailedFormat(null);
    setSaveNotice(null);
    try {
      await downloadSandboxReplayReport(data.id, format);
    } catch (error) {
      setDownloadError(sandboxReplayDownloadError(error));
      setDownloadFailedFormat(format);
    } finally {
      setDownloadPending(null);
    }
  }

  async function saveToFiles(format: 'json' | 'pdf'): Promise<void> {
    if (!data) return;
    setSavePending(format);
    setSaveNotice(null);
    setSaveError(null);
    setSaveFailedFormat(null);
    setDownloadError(null);
    setDownloadFailedFormat(null);
    try {
      await saveSandboxReplayReportToFiles(data.id, format);
      setSaveNotice(`${format.toUpperCase()} сохранён в Файлы.`);
    } catch (error) {
      setSaveError(sandboxReplayDownloadError(error));
      setSaveFailedFormat(format);
    } finally {
      setSavePending(null);
    }
  }

  function renderSection(): React.ReactNode {
    if (!reportData) return null;
    if (section === 'chart') {
      return (
        <SandboxV2ActionChart
          replayId={data.id}
          symbolByKey={symbolByKey}
          strategyNames={
            new Map<string, string>(templates.map((template) => [template.key, template.name]))
          }
        />
      );
    }
    if (section === 'positions') {
      return (
        <ReportPositions
          report={reportData.report}
          symbolByKey={symbolByKey}
          templates={templates}
        />
      );
    }
    if (section === 'trades') {
      return (
        <ReportTrades
          trades={reportData.report.trades}
          symbolByKey={symbolByKey}
          templates={templates}
        />
      );
    }
    if (section === 'intents') {
      return (
        <ReportIntents
          intents={reportData.report.intentJournal}
          symbolByKey={symbolByKey}
          templates={templates}
        />
      );
    }
    if (section === 'counterfactuals') {
      return (
        <ReportCounterfactuals
          counterfactuals={reportData.report.counterfactuals}
          symbolByKey={symbolByKey}
        />
      );
    }
    if (section === 'config') {
      return <ReportConfig replay={data} response={reportData} templates={templates} />;
    }
    return (
      <ReportOverview
        replay={data}
        response={reportData}
        templates={templates}
        symbolByKey={symbolByKey}
        onEditNote={() => setNoteOpen(true)}
      />
    );
  }

  const reportActions = (
    <div className="sandbox-v2-report-actions">
      <Button
        variant="ghost"
        className={`sandbox-v2-star-btn p-0 ${data.favorite ? 'is-active' : ''}`}
        aria-label={data.favorite ? 'Убрать из избранного' : 'В избранное'}
        aria-pressed={data.favorite}
        title={data.favorite ? 'Убрать из избранного' : 'В избранное'}
        onClick={toggleFavorite}
        disabled={updateReplay.isPending}
      >
        <BookmarkIcon filled={data.favorite} className="h-4 w-4" />
      </Button>
      <span className="sandbox-v2-tool-divider" aria-hidden="true" />
      <Button
        variant="secondary"
        className="p-0"
        aria-label="Заметка"
        title="Заметка и вердикт"
        onClick={() => setNoteOpen(true)}
      >
        <NotebookIcon className="h-4 w-4" />
      </Button>
      {canRepeat && onRepeat ? (
        <Button
          variant="secondary"
          className="p-0"
          aria-label="Повторить"
          title="Повторить прогон"
          onClick={() => onRepeat(data)}
        >
          <RefreshIcon className="h-4 w-4" />
        </Button>
      ) : null}
      {canCancel ? (
        <Button
          variant="danger"
          className="p-0"
          aria-label="Отменить"
          title="Отменить прогон"
          onClick={() => void cancel()}
          disabled={cancelReplay.isPending}
        >
          <StopIcon className="h-4 w-4" />
        </Button>
      ) : null}
      {canArchive ? (
        <Button
          variant="secondary"
          className="p-0"
          aria-label="В архив"
          title="Отправить в архив"
          onClick={() => void archive()}
          disabled={archiveReplay.isPending}
        >
          <ArchiveIcon className="h-4 w-4" />
        </Button>
      ) : null}
      {completed && reportData ? (
        <>
          <span className="sandbox-v2-tool-divider" aria-hidden="true" />
          <Button
            variant="secondary"
            className="p-0"
            aria-label="Скачать PDF"
            title="Скачать PDF"
            onClick={() => void download('pdf')}
            disabled={downloadPending !== null || savePending !== null}
            aria-busy={downloadPending === 'pdf'}
          >
            {downloadPending === 'pdf' ? (
              <RefreshIcon className="h-4 w-4 animate-spin" />
            ) : (
              <DocumentIcon className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="secondary"
            className="p-0"
            aria-label="Скачать JSON"
            title="Скачать JSON"
            onClick={() => void download('json')}
            disabled={downloadPending !== null || savePending !== null}
            aria-busy={downloadPending === 'json'}
          >
            {downloadPending === 'json' ? (
              <RefreshIcon className="h-4 w-4 animate-spin" />
            ) : (
              <DataIcon className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="secondary"
            className="p-0"
            aria-label="В Файлы PDF"
            title="Сохранить PDF в Файлы"
            onClick={() => void saveToFiles('pdf')}
            disabled={savePending !== null || downloadPending !== null}
            aria-busy={savePending === 'pdf'}
          >
            {savePending === 'pdf' ? (
              <RefreshIcon className="h-4 w-4 animate-spin" />
            ) : (
              <FolderDownIcon className="h-4 w-4" />
            )}
          </Button>
          <Button
            variant="secondary"
            className="p-0"
            aria-label="В Файлы JSON"
            title="Сохранить JSON в Файлы"
            onClick={() => void saveToFiles('json')}
            disabled={savePending !== null || downloadPending !== null}
            aria-busy={savePending === 'json'}
          >
            {savePending === 'json' ? (
              <RefreshIcon className="h-4 w-4 animate-spin" />
            ) : (
              <FolderIcon className="h-4 w-4" />
            )}
          </Button>
        </>
      ) : null}
    </div>
  );
  return (
    <div className="sandbox-v2 sandbox-v2--report">
      {completed ? (
        <div className="sandbox-v2-report-bar">
          <Button
            variant="ghost"
            className="sandbox-v2-back-btn sandbox-v2-report-back"
            onClick={onBack}
            title="Вернуться к списку прогонов"
          >
            <ChevronLeftIcon className="h-4 w-4" />К журналу
          </Button>
          <Tabs
            value={section}
            options={sandboxV2ReportSections.map((item) => {
              const count = counts[item.value];
              return {
                value: item.value,
                testId: `sandbox-v2-report-section-${item.value}`,
                label: (
                  <span className="sandbox-v2-report-tab-label">
                    <NavIcon name={item.icon} className="h-4 w-4" />
                    <span>{item.label}</span>
                    {count !== undefined ? (
                      <span className="sandbox-v2-report-tab-count">{count}</span>
                    ) : null}
                  </span>
                ),
              };
            })}
            onChange={setSection}
            ariaLabel="Разделы отчёта"
            className="sandbox-v2-report-tabs"
          />
          {reportActions}
        </div>
      ) : (
        <div className="sandbox-v2-report-head">
          <div className="sandbox-v2-subpage-title">
            <Button variant="ghost" className="sandbox-v2-back-btn" onClick={onBack}>
              <ChevronLeftIcon className="h-4 w-4" />
              Журнал
            </Button>
            <span className="sandbox-v2-breadcrumb-sep">/</span>
            <div className="sandbox-v2-report-title">
              <div className="sandbox-v2-report-title-line">
                <h2>{data.name}</h2>
                <Badge tone={sandboxReplayStatusTones[data.status]}>
                  {sandboxReplayStatusLabels[data.status]}
                </Badge>
                {data.archivedAt ? <Badge tone="neutral">Архив</Badge> : null}
                {data.strategyKey ? <Badge tone="info">{strategyName}</Badge> : null}
              </div>
              <div className="sandbox-v2-report-meta">
                <span>{sandboxReplayPeriodLabel(data.periodDays)}</span>
                <span>{sandboxReplayTokenSymbols(data.tokenKeys, symbolByKey)}</span>
                <span>Окно {sandboxReplayWindowLabel(data.fromTime, data.toTime)}</span>
                <span>seed {data.seed}</span>
                {data.eventCount !== null ? <span>{data.eventCount} событий</span> : null}
              </div>
            </div>
          </div>
          {reportActions}
        </div>
      )}

      {pageNotice ? (
        <SandboxV2Notice
          tone="neutral"
          action={
            onDismissNotice ? (
              <Button variant="ghost" onClick={onDismissNotice}>
                Скрыть
              </Button>
            ) : undefined
          }
        >
          {pageNotice}
        </SandboxV2Notice>
      ) : null}
      {actionNotice ? <SandboxV2Notice tone="success">{actionNotice}</SandboxV2Notice> : null}
      {actionError ? <SandboxV2Notice tone="danger">{actionError}</SandboxV2Notice> : null}
      {downloadError ? (
        <SandboxV2Notice
          tone="danger"
          action={
            downloadFailedFormat ? (
              <Button
                variant="secondary"
                onClick={() => void download(downloadFailedFormat)}
                disabled={downloadPending !== null || savePending !== null}
              >
                Повторить
              </Button>
            ) : undefined
          }
        >
          {downloadError}
        </SandboxV2Notice>
      ) : null}
      {saveError ? (
        <SandboxV2Notice
          tone="danger"
          action={
            saveFailedFormat ? (
              <Button
                variant="secondary"
                onClick={() => void saveToFiles(saveFailedFormat)}
                disabled={downloadPending !== null || savePending !== null}
              >
                Повторить
              </Button>
            ) : undefined
          }
        >
          {saveError}
        </SandboxV2Notice>
      ) : null}
      {saveNotice ? <SandboxV2Notice tone="success">{saveNotice}</SandboxV2Notice> : null}

      {!completed ? (
        <ReplayStateCard replay={data} symbolByKey={symbolByKey} />
      ) : report.isPending ? (
        <LoadingRows rows={6} />
      ) : report.isError ? (
        <ErrorState
          message={toRussianError(report.error, 'Не удалось загрузить отчёт прогона')}
          onRetry={() => void report.refetch()}
        />
      ) : reportData ? (
        <div className="sandbox-v2-report-content">{renderSection()}</div>
      ) : null}

      {noteOpen ? (
        <SandboxV2NoteDrawer
          key={data.id}
          replay={data}
          strategyName={strategyName}
          onClose={() => setNoteOpen(false)}
          onSaved={() => {
            setNoteOpen(false);
            setActionNotice('Заметка и вердикт сохранены.');
          }}
        />
      ) : null}
    </div>
  );
}
