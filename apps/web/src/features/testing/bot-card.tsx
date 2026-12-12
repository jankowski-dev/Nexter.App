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

function CardStat({
  label,
  value,
  hint,
  align = 'left',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  align?: 'left' | 'right';
}) {
  return (
    <div className={align === 'right' ? 'text-right' : 'text-left'}>
      <div className="text-[9px] font-medium uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-zinc-800">
        {value}
      </div>
      {hint ? <div className="mt-0.5 text-[10px]">{hint}</div> : null}
    </div>
  );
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
  const tone = daily.lt(0) ? 'negative' : daily.gt(0) ? 'positive' : 'neutral';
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
      className="cursor-pointer bg-white p-3 transition-colors hover:border-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <BotIcon
            icon={bot.icon}
            strategyIcon={bot.strategy.icon}
            tone={tone}
            className="h-11 w-11"
            alt=""
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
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
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
              {bot.lastTickAt ? (
                <span className="inline-flex items-center gap-1">
                  <RefreshIcon className="h-3.5 w-3.5" />
                  {formatDateTime(bot.lastTickAt)}
                </span>
              ) : null}
              {running ? (
                <span className="inline-flex items-center gap-1">
                  <ClockIcon className="h-3.5 w-3.5" />
                  в работе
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

      <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1.2fr_0.7fr_1fr_auto]">
        <CardStat label="Бюджет" value={formatUsd(bot.stats.budgetUsd)} />
        <CardStat
          label="Капитал"
          value={formatUsd(bot.stats.equityUsd)}
          hint={
            capitalPct !== null ? (
              <span className={capitalTone}>{formatPct(capitalPct)} к бюджету</span>
            ) : null
          }
        />
        <CardStat
          label="Прибыль / Убыток за сегодня"
          value={
            <span>
              <span className="text-positive">{formatUsd(bot.todayStats.grossProfitUsd)}</span>
              <span className="mx-1 text-zinc-300">/</span>
              <span className="text-negative">{formatUsd(bot.todayStats.grossLossUsd)}</span>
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
        <CardStat
          align="right"
          label="PL за сегодня"
          value={
            <span
              className={`text-2xl font-semibold ${daily.lt(0) ? 'text-negative' : daily.gt(0) ? 'text-positive' : 'text-zinc-800'}`}
            >
              {formatSignedUsd(bot.todayStats.plUsd)}
            </span>
          }
        />
      </div>
    </Card>
  );
}
