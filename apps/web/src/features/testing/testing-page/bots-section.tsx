import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { FanIcon } from '@/components/live-refresh-indicator';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatUsd } from '@/lib/format';
import type { BotSummary } from '@nexter/contracts';
import { BotIcon } from '../bot-icon';
import { BotUptimeText } from '../bot-uptime';
import { BotStats } from './bot-stats';
import { botPnlTone, sortOptions, type Sort } from './helpers';

export function BotsSection({
  sort,
  onSortChange,
  botsPending,
  botsIsError,
  botsError,
  onRetry,
  sortedBots,
  busy,
  onCreateBot,
  onOpenBotDetail,
  onEditBot,
  onDuplicateBot,
  onStartBot,
  onStopBot,
}: {
  sort: Sort;
  onSortChange: (sort: Sort) => void;
  botsPending: boolean;
  botsIsError: boolean;
  botsError: unknown;
  onRetry: () => void;
  sortedBots: BotSummary[];
  busy: boolean;
  onCreateBot: () => void;
  onOpenBotDetail: (id: string) => void;
  onEditBot: (bot: BotSummary) => void;
  onDuplicateBot: (bot: BotSummary) => void;
  onStartBot: (id: string) => void;
  onStopBot: (id: string) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Сортировка роботов"
          className="flex flex-wrap gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1"
        >
          {sortOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={sort === option.value}
              onClick={() => onSortChange(option.value)}
              className={`rounded-md px-3 py-1.5 text-sm ${
                sort === option.value
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Button onClick={onCreateBot}>Добавить робота</Button>
      </div>
      {botsPending ? (
        <LoadingRows rows={6} />
      ) : botsIsError ? (
        <ErrorState
          message={toRussianError(botsError, 'Не удалось загрузить роботов')}
          onRetry={onRetry}
        />
      ) : sortedBots.length === 0 ? (
        <Card>
          <CardTitle>Роботов пока нет</CardTitle>
          <CardDescription>
            Добавьте робота, выберите встроенную стратегию, токены и бюджет.
          </CardDescription>
          <Button className="mt-4" onClick={onCreateBot}>
            Добавить робота
          </Button>
        </Card>
      ) : (
        <div className="space-y-2">
          {sortedBots.map((bot) => (
            <Card
              key={bot.id}
              role="button"
              tabIndex={0}
              aria-label={`Открыть робота ${bot.name}`}
              className={`cursor-pointer p-3 transition-colors hover:border-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${botPnlTone(bot)}`}
              onClick={() => onOpenBotDetail(bot.id)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpenBotDetail(bot.id);
                }
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <BotIcon
                    icon={bot.icon}
                    strategyIcon={bot.strategy.icon}
                    className="h-10 w-10"
                    alt=""
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {bot.status === 'running' ? <FanIcon spinning /> : null}
                      <span className="text-base font-semibold text-zinc-900">{bot.name}</span>
                      <Badge tone={bot.status === 'running' ? 'success' : 'neutral'}>
                        {bot.status === 'running'
                          ? 'Работает'
                          : bot.status === 'draft'
                            ? 'Черновик'
                            : 'Остановлен'}
                      </Badge>
                      <Badge tone="info">{bot.strategy.name}</Badge>
                      {bot.origin === 'ai' ? (
                        <Badge tone="warning">
                          ИИ{bot.evaluationTimeframe ? ` · ${bot.evaluationTimeframe}` : ''}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {bot.description || 'Без описания'} · бюджет {formatUsd(bot.budgetUsd)}
                      {bot.lastTickAt ? ` · тик ${formatDateTime(bot.lastTickAt)}` : ''}
                      {bot.status === 'running' ? (
                        <>
                          {' · в работе '}
                          <BotUptimeText
                            startedAt={bot.startedAt}
                            running
                            className="font-mono text-zinc-700"
                          />
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div
                  className="flex shrink-0 flex-wrap gap-1"
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <Button
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    onClick={() => onEditBot(bot)}
                    disabled={busy}
                    title={
                      bot.status === 'running'
                        ? 'Остановить робота и изменить настройки'
                        : undefined
                    }
                  >
                    Настройки
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    onClick={() => onDuplicateBot(bot)}
                    disabled={busy}
                  >
                    Дублировать
                  </Button>
                  {bot.status === 'running' ? (
                    <Button
                      variant="secondary"
                      className="h-8 px-2 text-xs"
                      onClick={() => onStopBot(bot.id)}
                      disabled={busy}
                    >
                      Остановить
                    </Button>
                  ) : (
                    <Button
                      className="h-8 px-2 text-xs"
                      onClick={() => onStartBot(bot.id)}
                      disabled={busy}
                    >
                      Запустить
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-3">
                <BotStats bot={bot} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
