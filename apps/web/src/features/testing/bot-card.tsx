import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ClockIcon, CopyIcon, PlayIcon, RefreshIcon, StopIcon } from '@/components/ui/icons';
import { NavIcon } from '@/components/nav-icon';
import { FanIcon } from '@/components/live-refresh-indicator';
import { formatDateTime, formatPct, formatSignedUsd, formatUsd } from '@/lib/format';
import { Decimal } from 'decimal.js';
import type { ReactNode } from 'react';
import type { BotSummary } from '@nexter/contracts';
import { BotIcon } from './bot-icon';
import { BotUptimeText } from './bot-uptime';

function CardStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 text-left">
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-zinc-800">
        {value}
      </div>
    </div>
  );
}

function pnlTone(value: Decimal): string {
  return value.lt(0) ? 'text-negative' : value.gt(0) ? 'text-positive' : 'text-zinc-800';
}

export function BotCard({
  bot,
  busy,
  onOpen,
  onEdit,
  onDuplicate,
  onStart,
  onStop,
}: {
  bot: BotSummary;
  busy: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onStart: () => void;
  onStop: () => void;
}) {
  const running = bot.status === 'running';
  const daily = new Decimal(bot.todayStats.plUsd);
  const allTime = new Decimal(bot.stats.totalPnlUsd);
  const tone = allTime.lt(0) ? 'negative' : allTime.gt(0) ? 'positive' : 'neutral';
  const cardTone =
    tone === 'positive'
      ? 'border-positive-soft'
      : tone === 'negative'
        ? 'border-negative-soft'
        : '';
  const budget = new Decimal(bot.budgetUsd);
  const equity = new Decimal(bot.stats.equityUsd);
  const capitalPct = budget.gt(0) ? equity.minus(budget).div(budget).mul(100).toFixed(2) : null;
  const capitalTone =
    capitalPct === null
      ? 'text-zinc-500'
      : new Decimal(capitalPct).lt(0)
        ? 'text-negative'
        : new Decimal(capitalPct).gt(0)
          ? 'text-positive'
          : 'text-zinc-500';

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`Открыть робота ${bot.name}`}
      className={`cursor-pointer bg-white p-3 transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${cardTone}`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <BotIcon
            icon={bot.icon}
            strategyIcon={bot.strategy.icon}
            tone={tone}
            className="h-11 w-11"
            alt=""
          />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            {running ? <FanIcon spinning /> : null}
            <span className="text-base font-semibold text-zinc-900">{bot.name}</span>
            <Badge tone={running ? 'success' : 'neutral'}>
              {running ? 'Работает' : bot.status === 'draft' ? 'Черновик' : 'Остановлен'}
            </Badge>
            <Badge tone="info">{bot.strategy.name}</Badge>
            {bot.origin === 'ai' ? (
              <Badge tone="warning">
                ИИ{bot.evaluationTimeframe ? ` · ${bot.evaluationTimeframe}` : ''}
              </Badge>
            ) : null}
            <div className="ml-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
              {bot.lastTickAt ? (
                <span className="inline-flex items-center gap-1">
                  <RefreshIcon className="h-3.5 w-3.5" />
                  {formatDateTime(bot.lastTickAt)}
                </span>
              ) : null}
              {running ? (
                <span className="inline-flex items-center gap-1">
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
        </div>
        <div
          className="flex shrink-0 items-center gap-0.5"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Button
            variant="ghost"
            className="h-8 w-8 p-0"
            aria-label={`Настройки робота ${bot.name}`}
            title="Настройки"
            onClick={onEdit}
            disabled={busy}
          >
            <NavIcon name="settings" className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            className="h-8 w-8 p-0"
            aria-label={`Дублировать робота ${bot.name}`}
            title="Дублировать"
            onClick={onDuplicate}
            disabled={busy}
          >
            <CopyIcon className="h-4 w-4" />
          </Button>
          {running ? (
            <Button
              variant="ghost"
              className="h-8 w-8 p-0 text-negative"
              aria-label={`Остановить робота ${bot.name}`}
              title="Остановить"
              onClick={onStop}
              disabled={busy}
            >
              <StopIcon className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="h-8 w-8 p-0 text-positive"
              aria-label={`Запустить робота ${bot.name}`}
              title="Запустить"
              onClick={onStart}
              disabled={busy}
            >
              <PlayIcon className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
          <CardStat label="Бюджет" value={formatUsd(bot.stats.budgetUsd)} />
          <CardStat
            label="Капитал"
            value={
              <span className="inline-flex items-baseline gap-1.5">
                <span>{formatUsd(bot.stats.equityUsd)}</span>
                {capitalPct !== null ? (
                  <span
                    className={`text-[10px] font-semibold ${capitalTone}`}
                    title="Изменение к бюджету"
                  >
                    {formatPct(capitalPct)}
                  </span>
                ) : null}
              </span>
            }
          />
          <CardStat
            label="Прибыль / Убыток"
            value={
              <span>
                <span className="text-positive">{formatUsd(bot.stats.grossProfitUsd)}</span>
                <span className="mx-1 text-zinc-300">/</span>
                <span className="text-negative">{formatUsd(bot.stats.grossLossUsd)}</span>
              </span>
            }
          />
          <CardStat label="PF" value={bot.stats.profitFactor ?? '—'} />
          <CardStat
            label="Активные / закрытые"
            value={
              <span>
                <span className="text-positive">{bot.stats.openPositions}</span>
                <span className="mx-1 text-zinc-300">/</span>
                <span className="text-zinc-900">{bot.stats.tradesCount}</span>
              </span>
            }
          />
        </div>
        <div className="ml-auto mr-8 shrink-0 text-right">
          <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">
            PL за сегодня <span className="text-zinc-300">/</span> PL за всё время
          </div>
          <div className="mt-0.5 flex items-baseline justify-end gap-2 font-mono text-xl font-semibold tracking-tight tabular-nums">
            <span className={pnlTone(daily)}>{formatSignedUsd(bot.todayStats.plUsd)}</span>
            <span className="text-base font-normal text-zinc-300">/</span>
            <span className={pnlTone(allTime)}>{formatSignedUsd(bot.stats.totalPnlUsd)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
