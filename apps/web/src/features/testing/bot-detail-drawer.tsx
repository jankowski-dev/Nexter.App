import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import {
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  RefreshIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { TokenIcon } from '@/components/token-icon';
import { BotIcon } from './bot-icon';
import { BotEquityChart } from './bot-equity-chart';
import {
  fetchBotEvents,
  fetchBotTelemetry,
  fetchBotTradeSummaries,
  fetchBotTrades,
  fetchTradingBot,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatDateTime,
  formatPrice,
  formatRatio,
  formatRelativeTime,
  formatSignedUsd,
  formatUsd,
  pluralizeRu,
  pnlTone,
} from '@/lib/format';
import { formatTokenAmountForTrade } from '@/lib/token-amount';
import { cn } from '@/lib/utils';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BotUptimeText } from './bot-uptime';
import { BotStatsPanel } from './bot-stats-panel';
import { CollapsibleCard } from './collapsible-card';
import { formatStrategyParamValue } from '@/lib/strategy-params';
import type { BotEvent, BotStatus, BotStrategyTemplate, BotSummary } from '@nexter/contracts';

const statusLabels: Record<BotStatus, string> = {
  draft: 'Черновик',
  running: 'Работает',
  stopped: 'Остановлен',
};

const HISTORY_PAGE_SIZE = 10;

function downloadJson(name: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function safeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

const eventLabels: Record<string, string> = {
  created: 'создан',
  started: 'запуск',
  stopped: 'остановка',
  buy: 'покупка',
  sell: 'продажа',
  error: 'ошибка',
  reset: 'сброс',
  archived: 'архив',
  closed_all: 'закрытие позиций',
  token_removed: 'токен удалён',
};

function eventIcon(type: string): OmIconName {
  if (type === 'buy') return 'deposit';
  if (type === 'sell' || type === 'closed_all') return 'withdraw';
  if (type === 'started') return 'activity';
  if (type === 'stopped') return 'clock';
  if (type === 'error') return 'alert';
  if (type === 'created') return 'pencil';
  if (type === 'reset' || type === 'token_removed') return 'refresh';
  return 'info';
}

function commandTone(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return '';
  return number > 0 ? 'text-positive' : 'text-negative';
}

function EventRows({ events }: { events: readonly BotEvent[] }) {
  return (
    <div className="robot-event-list">
      {events.map((event) => (
        <div key={event.id} className="robot-event-row">
          <span className="robot-event-icon" aria-hidden="true">
            <OmIcon name={eventIcon(event.type)} />
          </span>
          <div className="robot-event-copy">
            <b>{eventLabels[event.type] ?? event.type}</b>
            {event.message ? <span>{event.message}</span> : null}
          </div>
          <span className="robot-event-time">{formatDateTime(event.createdAt)}</span>
        </div>
      ))}
    </div>
  );
}

export function BotDetailDrawer({
  botId,
  open,
  onClose,
  onEdit,
  onDuplicate,
  onStart,
  onStop,
  onClosePositions,
  onArchive,
  onShowStrategy,
  busy,
}: {
  botId: string | null;
  open: boolean;
  onClose: () => void;
  onEdit: (bot: BotSummary) => void;
  onDuplicate: (bot: BotSummary) => void;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onClosePositions: (id: string) => void;
  onArchive: (id: string) => void;
  onShowStrategy?: (strategy: BotStrategyTemplate) => void;
  busy: boolean;
}) {
  const detail = useQuery({
    queryKey: ['trading-bot', botId],
    queryFn: () => fetchTradingBot(botId as string),
    enabled: Boolean(botId) && open,
    refetchInterval: 15_000,
  });
  const trades = useInfiniteQuery({
    queryKey: ['trading-bot-trades', botId],
    queryFn: ({ pageParam }) => fetchBotTrades(botId as string, HISTORY_PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.data.length === HISTORY_PAGE_SIZE ? allPages.length * HISTORY_PAGE_SIZE : undefined,
    enabled: Boolean(botId) && open,
    refetchInterval: 15_000,
  });
  const events = useInfiniteQuery({
    queryKey: ['trading-bot-events', botId],
    queryFn: ({ pageParam }) => fetchBotEvents(botId as string, HISTORY_PAGE_SIZE, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.data.length === HISTORY_PAGE_SIZE ? allPages.length * HISTORY_PAGE_SIZE : undefined,
    enabled: Boolean(botId) && open,
    refetchInterval: 15_000,
  });
  const tradeRows = trades.data?.pages.flatMap((page) => page.data) ?? [];
  const eventRows = events.data?.pages.flatMap((page) => page.data) ?? [];
  const tradeSummaries = useQuery({
    queryKey: ['trading-bot-trade-summaries', botId],
    queryFn: () => fetchBotTradeSummaries(botId as string),
    enabled: Boolean(botId) && open,
    refetchInterval: 15_000,
  });
  const [positionsLimit, setPositionsLimit] = useState(10);
  const [ordersTab, setOrdersTab] = useState<'open' | 'closed'>('open');
  const [detailTab, setDetailTab] = useState<'overview' | 'orders' | 'journal'>('overview');
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  useEffect(() => {
    setPositionsLimit(10);
    setOrdersTab('open');
    setDetailTab('overview');
    setTelemetryLoading(false);
    setTelemetryError(null);
  }, [botId, open]);

  if (!botId) return null;
  if (detail.isPending) {
    return (
      <Drawer open={open} onClose={onClose} title="Бот" size="lg">
        <LoadingRows rows={8} />
      </Drawer>
    );
  }
  if (detail.isError || !detail.data) {
    return (
      <Drawer open={open} onClose={onClose} title="Бот" size="lg">
        <ErrorState
          message={toRussianError(detail.error, 'Не удалось загрузить бота')}
          onRetry={() => void detail.refetch()}
        />
      </Drawer>
    );
  }

  const { bot, strategy, strategyParams, tokens, positions } = detail.data;
  const stats = bot.stats;
  const running = bot.status === 'running';
  const closedRows = tradeRows.filter((trade) => trade.side === 'sell');
  const ordersCount = positions.length + closedRows.length;
  const eventsCount = eventRows.length;
  const positionTokenCount = new Set(positions.map((position) => position.asset.id)).size;

  function latestBuyAt(trade: (typeof tradeRows)[number]): string | null {
    const buy = tradeRows.find(
      (candidate) =>
        candidate.side === 'buy' &&
        candidate.asset.id === trade.asset.id &&
        candidate.executedAt < trade.executedAt,
    );
    return buy?.executedAt ?? null;
  }

  async function downloadTelemetry(): Promise<void> {
    if (telemetryLoading) return;
    setTelemetryLoading(true);
    setTelemetryError(null);
    try {
      const report = await fetchBotTelemetry(bot.id);
      downloadJson(
        `nexter-telemetry-${safeName(bot.name)}-${report.range.from.slice(0, 10)}-${report.range.to.slice(0, 10)}.json`,
        report,
      );
    } catch (error) {
      setTelemetryError(toRussianError(error, 'Не удалось скачать телеметрию робота'));
    } finally {
      setTelemetryLoading(false);
    }
  }

  const overview = (
    <div className="robot-tab-stack">
      <div className="robot-hero-grid">
        <div className="robot-hero-card robot-hero-card--primary">
          <span className="robot-hero-label">PL за сегодня</span>
          <span className={cn('robot-hero-value', commandTone(bot.todayStats.plUsd))}>
            {formatSignedUsd(bot.todayStats.plUsd)}
          </span>
          <span className="robot-hero-sub">
            <span className="robot-dot" aria-hidden="true" />
            PL всего{' '}
            <b className={commandTone(stats.totalPnlUsd)}>{formatSignedUsd(stats.totalPnlUsd)}</b>
          </span>
        </div>
        <div className="robot-hero-card">
          <span className="robot-hero-label">Капитал</span>
          <span className="robot-hero-value robot-hero-value--sm">
            {formatUsd(stats.equityUsd)}
          </span>
          <span className="robot-hero-sub">
            PF <b>{formatRatio(stats.profitFactor)}</b>
          </span>
        </div>
        <div className="robot-hero-card">
          <span className="robot-hero-label">Свободные стейблы</span>
          <span className="robot-hero-value robot-hero-value--sm">{formatUsd(stats.cashUsd)}</span>
          <span className="robot-hero-sub">из {formatUsd(stats.budgetUsd)} бюджета</span>
        </div>
        <div className="robot-hero-card">
          <span className="robot-hero-label">В позициях</span>
          <span className="robot-hero-value robot-hero-value--sm">
            {formatUsd(stats.positionsValueUsd)}
          </span>
          <span className="robot-hero-sub">
            {positionTokenCount} {pluralizeRu(positionTokenCount, 'токен', 'токена', 'токенов')} ·{' '}
            {positions.length} {pluralizeRu(positions.length, 'ордер', 'ордера', 'ордеров')}
          </span>
        </div>
      </div>

      <BotEquityChart botId={botId} open={open} currentEquityUsd={stats.equityUsd} />

      <div className="robot-two-col">
        <CollapsibleCard
          title="Параметры стратегии"
          subtitle={`${strategy.name} · ${strategy.description}`}
          icon={
            <span className="robot-icon-tile robot-icon-tile--primary" aria-hidden="true">
              <OmIcon name="bolt" />
            </span>
          }
          action={
            onShowStrategy ? (
              <button
                type="button"
                className="robot-link-chip"
                onClick={() => onShowStrategy(strategy)}
              >
                Что это?
              </button>
            ) : null
          }
          className="robot-card robot-params-card"
        >
          <div className="robot-kv-grid">
            {strategy.paramFields.map((field) => (
              <div key={field.key} className="robot-kv">
                <div className="robot-kv-label">{field.label}</div>
                <div className="robot-kv-value">
                  {formatStrategyParamValue(field, strategyParams[field.key])}
                </div>
              </div>
            ))}
          </div>
        </CollapsibleCard>

        <Card className="robot-card robot-tokens-card">
          <div className="robot-card-head">
            <div className="robot-card-title-wrap">
              <span className="robot-icon-tile robot-icon-tile--success" aria-hidden="true">
                <OmIcon name="coins" />
              </span>
              <div>
                <h3 className="robot-card-title">Токены</h3>
                <p className="robot-card-sub">Разрешены для торговли роботом</p>
              </div>
            </div>
            <span className="robot-card-count">{tokens.length}</span>
          </div>
          {tokens.length === 0 ? (
            <span className="robot-muted">Нет</span>
          ) : (
            <div className="robot-token-chips">
              {tokens.map((token) => (
                <span key={token.assetId} className="robot-token-chip">
                  <TokenIcon
                    logoUrl={token.logoUrl}
                    symbol={token.symbol}
                    className="h-5 w-5 text-[8px]"
                  />
                  {token.symbol}
                  <span className="robot-token-chain">{token.chainCode}</span>
                </span>
              ))}
            </div>
          )}
          <div className="robot-divider" />
          <div className="robot-kv-grid">
            <div className="robot-kv">
              <div className="robot-kv-label">Комиссия</div>
              <div className="robot-kv-value">{bot.feeBps} bps</div>
            </div>
            <div className="robot-kv">
              <div className="robot-kv-label">Проскальзывание</div>
              <div className="robot-kv-value">{bot.slippageBps} bps</div>
            </div>
            <div className="robot-kv">
              <div className="robot-kv-label">Пауза после сделки</div>
              <div className="robot-kv-value">{bot.cooldownMinutes} мин</div>
            </div>
            <div className="robot-kv">
              <div className="robot-kv-label">Дневной лимит убытка</div>
              <div className="robot-kv-value">{bot.maxDailyLossPct}%</div>
            </div>
          </div>
        </Card>
      </div>

      <CollapsibleCard
        title="Настройки"
        subtitle="Бюджет, лимиты и исполнение"
        icon={
          <span className="robot-icon-tile" aria-hidden="true">
            <OmIcon name="sliders" />
          </span>
        }
        className="robot-card robot-settings-card"
      >
        <div className="robot-kv-grid robot-kv-grid--4">
          <div className="robot-kv">
            <div className="robot-kv-label">Бюджет</div>
            <div className="robot-kv-value">{formatUsd(bot.budgetUsd)}</div>
          </div>
          <div className="robot-kv">
            <div className="robot-kv-label">Макс. позиций</div>
            <div className="robot-kv-value">{bot.maxPositions}</div>
          </div>
          <div className="robot-kv">
            <div className="robot-kv-label">Размер позиции</div>
            <div className="robot-kv-value">{bot.positionSizePct}%</div>
          </div>
          <div className="robot-kv">
            <div className="robot-kv-label">Пауза после сделки</div>
            <div className="robot-kv-value">{bot.cooldownMinutes} мин</div>
          </div>
          <div className="robot-kv">
            <div className="robot-kv-label">Комиссия</div>
            <div className="robot-kv-value">{bot.feeBps} bps</div>
          </div>
          <div className="robot-kv">
            <div className="robot-kv-label">Проскальзывание</div>
            <div className="robot-kv-value">{bot.slippageBps} bps</div>
          </div>
          <div className="robot-kv">
            <div className="robot-kv-label">Дневной лимит убытка</div>
            <div className="robot-kv-value">{bot.maxDailyLossPct}%</div>
          </div>
        </div>
      </CollapsibleCard>

      <BotStatsPanel
        stats={stats}
        rows={tradeSummaries.data?.data ?? []}
        loading={tradeSummaries.isPending}
        error={
          tradeSummaries.isError
            ? toRussianError(tradeSummaries.error, 'Не удалось загрузить статистику по токенам')
            : undefined
        }
        onRetry={() => void tradeSummaries.refetch()}
      />

      <Card className="robot-card robot-events-preview">
        <div className="robot-card-head">
          <div className="robot-card-title-wrap">
            <span className="robot-icon-tile" aria-hidden="true">
              <OmIcon name="activity" />
            </span>
            <div>
              <h3 className="robot-card-title">Последние события</h3>
              <p className="robot-card-sub">Что делал робот</p>
            </div>
          </div>
          <button type="button" className="robot-link-chip" onClick={() => setDetailTab('journal')}>
            Все события
          </button>
        </div>
        {events.isError ? (
          <p className="robot-inline-error">
            {toRussianError(events.error, 'Не удалось загрузить журнал')}
          </p>
        ) : eventRows.length === 0 ? (
          <p className="robot-muted">Событий нет.</p>
        ) : (
          <EventRows events={eventRows.slice(0, 3)} />
        )}
      </Card>
    </div>
  );

  const ordersContent = (
    <div className="robot-tab-stack">
      <div className="robot-hero-grid robot-hero-grid--3">
        <div className="robot-hero-card">
          <span className="robot-hero-label">Открытых ордеров</span>
          <span className="robot-hero-value robot-hero-value--sm">{positions.length}</span>
          <span className="robot-hero-sub">
            {positionTokenCount} {pluralizeRu(positionTokenCount, 'токен', 'токена', 'токенов')}
          </span>
        </div>
        <div className="robot-hero-card">
          <span className="robot-hero-label">Стоимость позиций</span>
          <span className="robot-hero-value robot-hero-value--sm">
            {formatUsd(stats.positionsValueUsd)}
          </span>
          <span className={cn('robot-hero-sub', pnlTone(stats.unrealizedPnlUsd))}>
            {formatSignedUsd(stats.unrealizedPnlUsd)} нереализовано
          </span>
        </div>
        <div className="robot-hero-card">
          <span className="robot-hero-label">Свободно</span>
          <span className="robot-hero-value robot-hero-value--sm">{formatUsd(stats.cashUsd)}</span>
          <span className="robot-hero-sub">из {formatUsd(stats.budgetUsd)} бюджета</span>
        </div>
      </div>

      <Card className="robot-card robot-orders-card">
        <div className="robot-card-head">
          <div className="robot-card-title-wrap">
            <span className="robot-icon-tile robot-icon-tile--primary" aria-hidden="true">
              <OmIcon name="list" />
            </span>
            <div>
              <h3 className="robot-card-title">Ордера</h3>
              <p className="robot-card-sub">Позиции и закрытые сделки робота</p>
            </div>
          </div>
          <SegmentedControl
            value={ordersTab}
            onChange={setOrdersTab}
            options={[
              { value: 'open', label: 'Открытые' },
              { value: 'closed', label: 'Закрытые' },
            ]}
            ariaLabel="Ордера робота"
            role="tablist"
            size="sm"
            tone="sky"
          />
        </div>
        {ordersTab === 'open' ? (
          positions.length === 0 ? (
            <CardDescription>Открытых ордеров нет.</CardDescription>
          ) : (
            <>
              <div className="robot-table-wrap">
                <table className="robot-table">
                  <thead>
                    <tr>
                      <th>Токен</th>
                      <th>Открыт</th>
                      <th className="text-right">Кол-во</th>
                      <th className="text-right">Средняя</th>
                      <th className="text-right">Сейчас</th>
                      <th className="text-right">Стоимость</th>
                      <th className="text-right">PL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.slice(0, positionsLimit).map((position) => (
                      <tr key={position.asset.id}>
                        <td>
                          <div className="robot-table-token">
                            <TokenIcon
                              logoUrl={position.asset.logoUrl}
                              symbol={position.asset.symbol}
                              className="h-7 w-7 text-[8px]"
                            />
                            <span className="font-semibold">{position.asset.symbol}</span>
                            <Badge tone="success">Открыт</Badge>
                          </div>
                        </td>
                        <td>
                          <span title={formatDateTime(position.openedAt)}>
                            {formatDate(position.openedAt)}
                          </span>
                        </td>
                        <td className="text-right font-mono">
                          {formatTokenAmountForTrade(position.amount, position.currentPriceUsd)}
                        </td>
                        <td className="text-right font-mono">{formatPrice(position.avgCostUsd)}</td>
                        <td className="text-right font-mono">
                          {formatPrice(position.currentPriceUsd)}
                        </td>
                        <td className="text-right font-mono">{formatUsd(position.valueUsd)}</td>
                        <td
                          className={cn('text-right font-mono', pnlTone(position.unrealizedPnlUsd))}
                        >
                          {formatSignedUsd(position.unrealizedPnlUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {positions.length > positionsLimit ? (
                <div className="robot-more-row">
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    onClick={() => setPositionsLimit((current) => current + 10)}
                  >
                    Ещё
                  </Button>
                </div>
              ) : null}
            </>
          )
        ) : closedRows.length === 0 ? (
          <CardDescription>Закрытых ордеров нет.</CardDescription>
        ) : (
          <>
            <div className="robot-table-wrap">
              <table className="robot-table">
                <thead>
                  <tr>
                    <th>Токен</th>
                    <th>Открыт</th>
                    <th>Закрыт</th>
                    <th className="text-right">Кол-во</th>
                    <th className="text-right">Цена</th>
                    <th className="text-right">Сумма</th>
                    <th className="text-right">PL</th>
                  </tr>
                </thead>
                <tbody>
                  {closedRows.map((trade) => {
                    const openedAt = latestBuyAt(trade);
                    return (
                      <tr key={trade.id}>
                        <td>
                          <div className="robot-table-token">
                            <TokenIcon
                              logoUrl={trade.asset.logoUrl}
                              symbol={trade.asset.symbol}
                              className="h-7 w-7 text-[8px]"
                            />
                            <span className="font-semibold">{trade.asset.symbol}</span>
                            <Badge tone="neutral">Закрыт</Badge>
                          </div>
                        </td>
                        <td>
                          {openedAt ? (
                            <span
                              title={`Последняя покупка перед продажей: ${formatDateTime(openedAt)}`}
                            >
                              {formatDate(openedAt)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <span title={formatDateTime(trade.executedAt)}>
                            {formatDate(trade.executedAt)}
                          </span>
                        </td>
                        <td className="text-right font-mono">
                          {formatTokenAmountForTrade(trade.amount, trade.priceUsd)}
                        </td>
                        <td className="text-right font-mono">{formatPrice(trade.priceUsd)}</td>
                        <td className="text-right font-mono">{formatUsd(trade.usdValue)}</td>
                        <td className={cn('text-right font-mono', pnlTone(trade.realizedPnlUsd))}>
                          {trade.realizedPnlUsd !== '0.00000000'
                            ? formatSignedUsd(trade.realizedPnlUsd)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {trades.hasNextPage ? (
              <div className="robot-more-row">
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={() => void trades.fetchNextPage()}
                  disabled={trades.isFetchingNextPage}
                >
                  {trades.isFetchingNextPage ? 'Загружаю…' : 'Ещё'}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );

  const journalContent = (
    <Card className="robot-card robot-journal-card">
      <div className="robot-card-head">
        <div className="robot-card-title-wrap">
          <span className="robot-icon-tile" aria-hidden="true">
            <OmIcon name="activity" />
          </span>
          <div>
            <h3 className="robot-card-title">Журнал бота</h3>
            <p className="robot-card-sub">События и действия стратегии</p>
          </div>
        </div>
        <span className="robot-card-count">{eventsCount}</span>
      </div>
      {events.isError ? (
        <p className="robot-inline-error">
          {toRussianError(events.error, 'Не удалось загрузить журнал')}
        </p>
      ) : eventRows.length === 0 ? (
        <CardDescription>Событий нет.</CardDescription>
      ) : (
        <EventRows events={eventRows} />
      )}
      {events.hasNextPage ? (
        <div className="robot-more-row">
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => void events.fetchNextPage()}
            disabled={events.isFetchingNextPage}
          >
            {events.isFetchingNextPage ? 'Загружаю…' : 'Ещё'}
          </Button>
        </div>
      ) : null}
    </Card>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={bot.name}
      size="lg"
      panelClassName="robot-sheet robot-detail-sheet"
      headerClassName="robot-sheet-header"
      bodyClassName="robot-sheet-body"
      footerClassName="robot-sheet-footer"
      headerStart={
        <div className="robot-sheet-head">
          <div className="robot-sheet-head-row">
            <BotIcon strategyIcon={strategy.icon} className="robot-bot-avatar h-11 w-11" />
            <div className="robot-sheet-title-wrap">
              <div className="robot-sheet-title-line">
                <h2 className="robot-sheet-title">{bot.name}</h2>
                <Badge tone={running ? 'success' : 'neutral'}>
                  {running ? <span className="robot-status-dot" aria-hidden="true" /> : null}
                  {statusLabels[bot.status]}
                </Badge>
                <Badge tone="info">{strategy.name}</Badge>
                {bot.origin === 'ai' ? (
                  <Badge tone="warning">
                    ИИ{bot.evaluationTimeframe ? ` · ${bot.evaluationTimeframe}` : ''}
                  </Badge>
                ) : null}
              </div>
              <div className="robot-sheet-meta">
                {bot.lastTickAt ? (
                  <span title={formatDateTime(bot.lastTickAt)}>
                    <RefreshIcon className="h-3.5 w-3.5" />
                    тик {formatRelativeTime(bot.lastTickAt)}
                  </span>
                ) : null}
                {running ? (
                  <span>
                    <ClockIcon className="h-3.5 w-3.5" />
                    <BotUptimeText startedAt={bot.startedAt} running />
                  </span>
                ) : null}
                <span>
                  PF <b>{formatRatio(stats.profitFactor)}</b>
                </span>
              </div>
            </div>
            <label className="robot-sheet-switch">
              <Switch
                checked={running}
                onChange={(checked) => {
                  if (checked) onStart(bot.id);
                  else onStop(bot.id);
                }}
                label={running ? 'Остановить робота' : 'Запустить робота'}
                disabled={busy}
              />
              <span>{running ? 'Работает' : 'Запустить'}</span>
            </label>
          </div>
          <Tabs
            value={detailTab}
            onChange={setDetailTab}
            ariaLabel="Разделы робота"
            className="robot-sheet-tabs"
            options={[
              { value: 'overview', label: 'Обзор', testId: 'robot-tab-overview' },
              {
                value: 'orders',
                label: (
                  <>
                    Ордера <span className="robot-tab-count">{ordersCount}</span>
                  </>
                ),
                testId: 'robot-tab-orders',
              },
              {
                value: 'journal',
                label: (
                  <>
                    Журнал <span className="robot-tab-count">{eventsCount}</span>
                  </>
                ),
                testId: 'robot-tab-journal',
              },
            ]}
          />
        </div>
      }
      footer={
        <div className="robot-foot">
          <Button
            variant="ghost"
            className="sig-danger-ghost robot-danger-button"
            onClick={() => onArchive(bot.id)}
            disabled={busy || positions.length > 0}
            title={positions.length > 0 ? 'Сначала закройте позиции' : undefined}
          >
            <TrashIcon className="h-4 w-4" />
            Удалить
          </Button>
          <div className="robot-foot-actions">
            {positions.length > 0 ? (
              <Button variant="secondary" onClick={() => onClosePositions(bot.id)} disabled={busy}>
                Закрыть позиции
              </Button>
            ) : null}
            <Button
              variant="secondary"
              onClick={() => void downloadTelemetry()}
              disabled={telemetryLoading}
            >
              <DownloadIcon className="h-4 w-4" />
              {telemetryLoading ? 'Собираю…' : 'Телеметрия'}
            </Button>
            <Button variant="secondary" onClick={() => onDuplicate(bot)} disabled={busy}>
              <CopyIcon className="h-4 w-4" />
              Дублировать
            </Button>
            <Button
              onClick={() => onEdit(bot)}
              disabled={busy}
              title={
                bot.status === 'running' ? 'Остановить робота и изменить настройки' : undefined
              }
            >
              <PencilIcon className="h-4 w-4" />
              Изменить
            </Button>
          </div>
        </div>
      }
    >
      <div key={botId} className="robot-detail-body">
        {telemetryError ? (
          <div className="robot-notice robot-notice--danger" role="alert">
            {telemetryError}
          </div>
        ) : null}
        {detailTab === 'overview'
          ? overview
          : detailTab === 'orders'
            ? ordersContent
            : journalContent}
      </div>
    </Drawer>
  );
}
