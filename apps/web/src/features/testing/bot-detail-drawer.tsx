import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { FanIcon } from '@/components/live-refresh-indicator';
import { ClockIcon, RefreshIcon } from '@/components/ui/icons';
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
  formatSignedUsd,
  formatUsd,
  pnlTone,
} from '@/lib/format';
import { formatTokenAmountForTrade } from '@/lib/token-amount';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BotUptimeText } from './bot-uptime';
import { BotStatsPanel } from './bot-stats-panel';
import { CollapsibleCard } from './collapsible-card';
import { formatStrategyParamValue } from './strategy-params';
import type { BotStatus, BotSummary } from '@nexter/contracts';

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
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  useEffect(() => {
    setPositionsLimit(10);
    setOrdersTab('open');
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

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        title={bot.name}
        headerStart={
          <div className="w-full min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <BotIcon strategyIcon={strategy.icon} className="h-10 w-10" />
              <FanIcon spinning={running} />
              <span className="min-w-0 truncate text-lg font-semibold text-zinc-900">
                {bot.name}
              </span>
              <Badge tone={running ? 'success' : 'neutral'}>{statusLabels[bot.status]}</Badge>
              <Badge tone="info">{strategy.name}</Badge>
              {bot.origin === 'ai' ? (
                <Badge tone="warning">
                  ИИ{bot.evaluationTimeframe ? ` · ${bot.evaluationTimeframe}` : ''}
                </Badge>
              ) : null}
              {bot.lastTickAt ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <RefreshIcon className="h-3.5 w-3.5" />
                  {formatDateTime(bot.lastTickAt)}
                </span>
              ) : null}
              {running ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <ClockIcon className="h-3.5 w-3.5" />
                  <BotUptimeText
                    startedAt={bot.startedAt}
                    running
                    className="font-mono text-zinc-700"
                  />
                </span>
              ) : null}
            </div>
          </div>
        }
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              variant="danger"
              onClick={() => onArchive(bot.id)}
              disabled={busy || positions.length > 0}
              title={positions.length > 0 ? 'Сначала закройте позиции' : undefined}
            >
              Удалить
            </Button>
            <div className="flex flex-wrap gap-2">
              {positions.length > 0 ? (
                <Button
                  variant="secondary"
                  onClick={() => onClosePositions(bot.id)}
                  disabled={busy}
                >
                  Закрыть позиции
                </Button>
              ) : null}
              {bot.status === 'running' ? (
                <Button variant="secondary" onClick={() => onStop(bot.id)} disabled={busy}>
                  Остановить
                </Button>
              ) : (
                <Button onClick={() => onStart(bot.id)} disabled={busy}>
                  Запустить
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => void downloadTelemetry()}
                disabled={telemetryLoading}
              >
                {telemetryLoading ? 'Собираю…' : 'Телеметрия'}
              </Button>
              <Button variant="secondary" onClick={() => onDuplicate(bot)} disabled={busy}>
                Дублировать
              </Button>
              <Button
                variant="secondary"
                onClick={() => onEdit(bot)}
                disabled={busy}
                title={
                  bot.status === 'running' ? 'Остановить робота и изменить настройки' : undefined
                }
              >
                Изменить
              </Button>
            </div>
          </div>
        }
      >
        <div key={botId} className="space-y-3">
          {telemetryError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
              {telemetryError}
            </div>
          ) : null}
          <BotEquityChart botId={botId} open={open} currentEquityUsd={stats.equityUsd} />

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Токены</CardTitle>
              <div className="flex flex-wrap justify-end gap-1.5">
                {tokens.length === 0 ? (
                  <span className="text-xs text-zinc-400">Нет</span>
                ) : (
                  tokens.map((token) => (
                    <span
                      key={token.assetId}
                      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700"
                    >
                      <TokenIcon
                        logoUrl={token.logoUrl}
                        symbol={token.symbol}
                        className="h-5 w-5 text-[9px]"
                      />
                      {token.symbol}
                      <span className="text-zinc-400">{token.chainCode}</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </Card>

          <CollapsibleCard title="Настройки">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
              <div>
                <div className="text-zinc-500">Бюджет</div>
                <div className="font-mono text-zinc-900">{formatUsd(bot.budgetUsd)}</div>
              </div>
              <div>
                <div className="text-zinc-500">Макс. позиций</div>
                <div className="font-mono text-zinc-900">{bot.maxPositions}</div>
              </div>
              <div>
                <div className="text-zinc-500">Размер позиции</div>
                <div className="font-mono text-zinc-900">{bot.positionSizePct}%</div>
              </div>
              <div>
                <div className="text-zinc-500">Пауза после сделки</div>
                <div className="font-mono text-zinc-900">{bot.cooldownMinutes} мин</div>
              </div>
              <div>
                <div className="text-zinc-500">Комиссия</div>
                <div className="font-mono text-zinc-900">{bot.feeBps} bps</div>
              </div>
              <div>
                <div className="text-zinc-500">Проскальзывание</div>
                <div className="font-mono text-zinc-900">{bot.slippageBps} bps</div>
              </div>
              <div>
                <div className="text-zinc-500">Дневной лимит убытка</div>
                <div className="font-mono text-zinc-900">{bot.maxDailyLossPct}%</div>
              </div>
            </div>
          </CollapsibleCard>

          <CollapsibleCard title="Параметры стратегии">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
              {strategy.paramFields.map((field) => {
                const value = strategyParams[field.key];
                return (
                  <div key={field.key}>
                    <div className="text-zinc-500">{field.label}</div>
                    <div className="font-mono text-zinc-900">
                      {formatStrategyParamValue(field, value)}
                    </div>
                  </div>
                );
              })}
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

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Ордера</CardTitle>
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
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                          <th className="py-2 pr-3 font-medium">Токен</th>
                          <th className="py-2 pr-3 font-medium">Открыт</th>
                          <th className="py-2 pr-3 text-right font-medium">Кол-во</th>
                          <th className="py-2 pr-3 text-right font-medium">Средняя</th>
                          <th className="py-2 pr-3 text-right font-medium">Сейчас</th>
                          <th className="py-2 pr-3 text-right font-medium">Стоимость</th>
                          <th className="py-2 text-right font-medium">PL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {positions.slice(0, positionsLimit).map((position) => (
                          <tr
                            key={position.asset.id}
                            className="border-b border-zinc-100 last:border-0"
                          >
                            <td className="py-2 pr-3">
                              <div className="flex items-center gap-2">
                                <TokenIcon
                                  logoUrl={position.asset.logoUrl}
                                  symbol={position.asset.symbol}
                                />
                                <span className="font-medium">{position.asset.symbol}</span>
                                <Badge tone="success">Открыт</Badge>
                              </div>
                            </td>
                            <td className="py-2 pr-3 text-xs text-zinc-500">
                              <span title={formatDateTime(position.openedAt)}>
                                {formatDate(position.openedAt)}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatTokenAmountForTrade(position.amount, position.currentPriceUsd)}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatPrice(position.avgCostUsd)}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatPrice(position.currentPriceUsd)}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatUsd(position.valueUsd)}
                            </td>
                            <td
                              className={`py-2 text-right font-mono ${pnlTone(position.unrealizedPnlUsd)}`}
                            >
                              {formatSignedUsd(position.unrealizedPnlUsd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {positions.length > positionsLimit ? (
                    <div className="mt-3 flex justify-center">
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
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                        <th className="py-2 pr-3 font-medium">Токен</th>
                        <th className="py-2 pr-3 font-medium">Открыт</th>
                        <th className="py-2 pr-3 font-medium">Закрыт</th>
                        <th className="py-2 pr-3 text-right font-medium">Кол-во</th>
                        <th className="py-2 pr-3 text-right font-medium">Цена</th>
                        <th className="py-2 pr-3 text-right font-medium">Сумма</th>
                        <th className="py-2 text-right font-medium">PL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {closedRows.map((trade) => {
                        const openedAt = latestBuyAt(trade);
                        return (
                          <tr key={trade.id} className="border-b border-zinc-100 last:border-0">
                            <td className="py-2 pr-3">
                              <div className="flex items-center gap-2">
                                <TokenIcon
                                  logoUrl={trade.asset.logoUrl}
                                  symbol={trade.asset.symbol}
                                />
                                <span className="font-medium">{trade.asset.symbol}</span>
                                <Badge tone="neutral">Закрыт</Badge>
                              </div>
                            </td>
                            <td className="py-2 pr-3 text-xs text-zinc-500">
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
                            <td className="py-2 pr-3 text-xs text-zinc-500">
                              <span title={formatDateTime(trade.executedAt)}>
                                {formatDate(trade.executedAt)}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatTokenAmountForTrade(trade.amount, trade.priceUsd)}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatPrice(trade.priceUsd)}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono">
                              {formatUsd(trade.usdValue)}
                            </td>
                            <td
                              className={`py-2 text-right font-mono ${pnlTone(trade.realizedPnlUsd)}`}
                            >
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
                  <div className="mt-3 flex justify-center">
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
          <CollapsibleCard title="Журнал бота">
            {events.isError ? (
              <p className="text-sm text-red-700">
                {toRussianError(events.error, 'Не удалось загрузить журнал')}
              </p>
            ) : eventRows.length === 0 ? (
              <CardDescription>Событий нет.</CardDescription>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                        <th className="py-2 pr-3 font-medium">Время</th>
                        <th className="py-2 pr-3 font-medium">Событие</th>
                        <th className="py-2 font-medium">Сообщение</th>
                      </tr>
                    </thead>
                    <tbody>
                      {eventRows.map((event) => (
                        <tr
                          key={event.id}
                          className="border-b border-zinc-100 align-top last:border-0"
                        >
                          <td className="whitespace-nowrap py-2 pr-3 text-xs text-zinc-500">
                            {formatDateTime(event.createdAt)}
                          </td>
                          <td className="py-2 pr-3">
                            <Badge tone={event.type === 'error' ? 'warning' : 'info'}>
                              {eventLabels[event.type] ?? event.type}
                            </Badge>
                          </td>
                          <td className="py-2 text-xs text-zinc-600">{event.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {events.hasNextPage ? (
                  <div className="mt-3 flex justify-center">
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
              </>
            )}
          </CollapsibleCard>
        </div>
      </Drawer>
    </>
  );
}
