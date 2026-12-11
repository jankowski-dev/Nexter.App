import { MiniLineChart } from '@/components/charts/mini-line-chart';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TokenIcon } from '@/components/token-icon';
import { fetchTradingBotStats, fetchTradingBots, fetchWatchlist } from '@/lib/api';
import { formatPct, formatPrice, formatSignedUsd, formatUsd } from '@/lib/format';
import { sampleWeeklyPoints } from '@/lib/weekly-chart';
import { Decimal } from 'decimal.js';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { PortfolioTokenSummary, WatchlistEntry } from '@nexter/contracts';

function sumUsd(values: readonly string[]): string {
  return values
    .reduce((total, value) => total.plus(new Decimal(value || '0')), new Decimal(0))
    .toFixed(2);
}

function PanelHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="text-sm font-medium text-zinc-600">{title}</div>
      {actions}
    </div>
  );
}

function PnlBadge({ value, labels }: { value: number; labels: [string, string, string] }) {
  const positive = value > 0;
  const negative = value < 0;
  return (
    <span
      className={`rounded-md px-2 py-1 text-[11px] font-medium ${
        positive
          ? 'bg-[#ecfdf5] text-[#047857]'
          : negative
            ? 'bg-rose-50 text-rose-700'
            : 'bg-zinc-100 text-zinc-600'
      }`}
    >
      {positive ? labels[0] : negative ? labels[1] : labels[2]}
    </span>
  );
}

function PnlScale({ loss, profit }: { loss: string; profit: string }) {
  const lossValue = Math.max(0, Number(loss) || 0);
  const profitValue = Math.max(0, Number(profit) || 0);
  const max = Math.max(lossValue, profitValue, 0.01);
  const lossWidth = (lossValue / max) * 50;
  const profitWidth = (profitValue / max) * 50;

  return (
    <div className="mt-4">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-zinc-100">
        <div
          className="absolute right-1/2 top-0 h-full rounded-l-full bg-[#e11d48]"
          style={{ width: `${lossWidth}%` }}
        />
        <div
          className="absolute left-1/2 top-0 h-full rounded-r-full bg-[#059669]"
          style={{ width: `${profitWidth}%` }}
        />
        <div className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-white/90" />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-zinc-400">
        <span>Убыток</span>
        <span>Прибыль</span>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div className={`mt-0.5 font-mono text-sm tabular-nums ${tone ?? 'text-zinc-800'}`}>
        {value}
      </div>
    </div>
  );
}

function MarketSparkline({ entry }: { entry: WatchlistEntry }) {
  const points = sampleWeeklyPoints(entry.sparkline ?? []).map((point) => ({
    label: point.date,
    value: Number(point.priceUsd),
  }));
  if (points.length < 2) return <span className="text-xs text-zinc-300">—</span>;
  const positive = (points.at(-1)?.value ?? 0) >= (points[0]?.value ?? 0);
  return (
    <div className="w-14">
      <MiniLineChart points={points} height={24} color={positive ? '#059669' : '#e11d48'} />
    </div>
  );
}

export function TradingPnlCard({
  summaries,
  cashUsd,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
}) {
  const invested = sumUsd(summaries.map((item) => item.investedUsd));
  const currentValue = sumUsd(summaries.map((item) => item.currentValueUsd));
  const positive = sumUsd(summaries.map((item) => item.positiveUnrealizedUsd));
  const negative = sumUsd(summaries.map((item) => item.negativeUnrealizedUsd));
  const total = new Decimal(positive).minus(negative).toFixed(2);
  const totalNumber = Number(total);
  const activeOrders = summaries.reduce((count, item) => count + item.openOrdersCount, 0);
  const activeSymbols = summaries
    .filter((item) => item.openOrdersCount > 0)
    .map((item) => item.asset.symbol);

  return (
    <Card className="flex h-full flex-col p-5">
      <PanelHeader
        title="Текущий P&L по всем сделкам"
        actions={<PnlBadge value={totalNumber} labels={['В плюсе', 'В убытке', 'Без P&L']} />}
      />
      <div
        className={`mt-3 font-mono text-4xl font-semibold tracking-tight tabular-nums ${
          totalNumber < 0 ? 'text-[#e11d48]' : totalNumber > 0 ? 'text-[#059669]' : 'text-zinc-800'
        }`}
      >
        {formatSignedUsd(total)}
      </div>
      <PnlScale loss={negative} profit={positive} />

      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
        <Stat label="Инвестировано" value={formatUsd(invested)} />
        <Stat label="Текущая стоимость" value={formatUsd(currentValue)} />
        <Stat label="Текущий плюс" value={formatSignedUsd(positive)} tone="text-[#047857]" />
        <Stat
          label="Текущий минус"
          value={formatSignedUsd(new Decimal(negative).neg().toFixed(2))}
          tone="text-[#be123c]"
        />
        <Stat label="Свободные стейблы" value={formatUsd(cashUsd)} />
        <Stat label="Активных ордеров" value={String(activeOrders)} />
      </div>

      <div className="mt-auto border-t border-zinc-100 pt-3">
        <div className="text-[11px] text-zinc-500">Токены в текущих сделках</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {activeSymbols.length === 0 ? (
            <span className="text-xs text-zinc-400">Нет</span>
          ) : (
            activeSymbols.slice(0, 8).map((symbol) => (
              <span
                key={symbol}
                className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600"
              >
                {symbol}
              </span>
            ))
          )}
          {activeSymbols.length > 8 ? (
            <span className="px-1 text-[11px] text-zinc-400">+{activeSymbols.length - 8}</span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export function MarketTodayCard() {
  const [side, setSide] = useState<'gainers' | 'losers'>('gainers');
  const market = useQuery({
    queryKey: ['overview-market'],
    queryFn: () => fetchWatchlist(false),
    staleTime: 60_000,
  });

  const rows = useMemo(() => {
    const entries = (market.data?.data ?? []).filter((item) => item.change24hPct !== null);
    const filtered = entries.filter((item) =>
      side === 'gainers' ? Number(item.change24hPct) >= 0 : Number(item.change24hPct) < 0,
    );
    return [...filtered]
      .sort((left, right) =>
        side === 'gainers'
          ? Number(right.change24hPct) - Number(left.change24hPct)
          : Number(left.change24hPct) - Number(right.change24hPct),
      )
      .slice(0, 4);
  }, [market.data, side]);

  return (
    <Card className="flex h-full flex-col p-5">
      <PanelHeader
        title="Рынок сегодня"
        actions={
          <SegmentedControl
            value={side}
            onChange={setSide}
            options={[
              { value: 'gainers', label: 'Gainers' },
              { value: 'losers', label: 'Losers' },
            ]}
            ariaLabel="Рынок сегодня"
            size="sm"
          />
        }
      />
      <div className="mt-2 flex-1 divide-y divide-zinc-100">
        {market.isPending ? (
          <div className="py-6 text-center text-xs text-zinc-400">Загружаю…</div>
        ) : rows.length === 0 ? (
          <div className="py-6 text-center text-xs text-zinc-400">Нет данных</div>
        ) : (
          rows.map((entry) => {
            const value = entry.change24hPct;
            const positive = value !== null && Number(value) >= 0;
            return (
              <div key={entry.id} className="flex items-center gap-2 py-2">
                <TokenIcon
                  logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
                  symbol={entry.asset.symbol}
                  className="h-7 w-7 shrink-0 text-[8px]"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-zinc-800">
                    {entry.asset.symbol}
                  </div>
                  <div className="truncate font-mono text-[11px] text-zinc-500">
                    {formatPrice(entry.priceUsd)}
                  </div>
                </div>
                <MarketSparkline entry={entry} />
                <div
                  className={`w-16 text-right font-mono text-xs tabular-nums ${
                    positive ? 'text-sky-600' : 'text-rose-600'
                  }`}
                >
                  {formatPct(value)}
                </div>
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}

export function BotsPnlCard() {
  const stats = useQuery({
    queryKey: ['trading-bot-stats', 'today', 'overview'],
    queryFn: () => fetchTradingBotStats('today'),
    staleTime: 60_000,
  });
  const bots = useQuery({
    queryKey: ['trading-bots', 'today', 'overview'],
    queryFn: () => fetchTradingBots(false, 'today'),
    staleTime: 60_000,
  });

  const botRows = useMemo(() => {
    const order: Record<string, number> = { running: 0, draft: 1, stopped: 2 };
    return [...(bots.data?.data ?? [])]
      .sort((left, right) => (order[left.status] ?? 9) - (order[right.status] ?? 9))
      .slice(0, 4);
  }, [bots.data]);

  const runningBots = (bots.data?.data ?? []).filter((bot) => bot.status === 'running').length;
  const openPositions = (bots.data?.data ?? []).reduce(
    (count, bot) => count + bot.stats.openPositions,
    0,
  );
  const plUsd = stats.data?.plUsd ?? '0';
  const totalNumber = Number(plUsd);

  return (
    <Card className="flex h-full flex-col p-5">
      <PanelHeader
        title="P&L роботов (сегодня)"
        actions={<PnlBadge value={totalNumber} labels={['В плюсе', 'В убытке', 'Без P&L']} />}
      />
      <div
        className={`mt-3 font-mono text-4xl font-semibold tracking-tight tabular-nums ${
          totalNumber > 0 ? 'text-[#059669]' : totalNumber < 0 ? 'text-[#e11d48]' : 'text-zinc-800'
        }`}
      >
        {stats.data ? formatSignedUsd(plUsd) : '—'}
      </div>
      <PnlScale loss={stats.data?.grossLossUsd ?? '0'} profit={stats.data?.grossProfitUsd ?? '0'} />
      <div className="mt-1 text-center text-[11px] text-zinc-500">
        PF: <span className="font-mono text-zinc-700">{stats.data?.profitFactor ?? '—'}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">
        <Stat label="Активных ботов" value={String(runningBots)} />
        <Stat label="Закрыто сегодня" value={String(stats.data?.closedTradesCount ?? 0)} />
        <Stat label="Открытых позиций" value={String(openPositions)} />
        <Stat label="Бюджет" value={formatUsd(stats.data?.budgetUsd ?? '0')} />
      </div>

      <div className="mt-auto border-t border-zinc-100 pt-3">
        <div className="text-[11px] text-zinc-500">Статус ботов</div>
        <div className="mt-1.5 space-y-1">
          {bots.isPending ? (
            <div className="text-xs text-zinc-400">Загружаю…</div>
          ) : botRows.length === 0 ? (
            <div className="text-xs text-zinc-400">Ботов нет</div>
          ) : (
            botRows.map((bot) => {
              const pnl = bot.periodStats?.realizedPnlUsd ?? '0';
              const negative = Number(pnl) < 0;
              return (
                <div key={bot.id} className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        bot.status === 'running'
                          ? 'bg-[#059669]'
                          : bot.status === 'draft'
                            ? 'bg-amber-500'
                            : 'bg-zinc-400'
                      }`}
                    />
                    <span className="truncate text-zinc-600">{bot.name}</span>
                  </span>
                  <span
                    className={`shrink-0 font-mono tabular-nums ${
                      negative ? 'text-rose-600' : 'text-[#047857]'
                    }`}
                  >
                    {formatSignedUsd(pnl)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Card>
  );
}

export function TradingOverviewCards({
  summaries,
  cashUsd,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <TradingPnlCard summaries={summaries} cashUsd={cashUsd} />
      <MarketTodayCard />
      <BotsPnlCard />
    </div>
  );
}
