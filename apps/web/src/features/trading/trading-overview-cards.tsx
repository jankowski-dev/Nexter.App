import { Card } from '@/components/ui/card';
import {
  CalculatorIcon,
  CoinStacksIcon,
  CoinsIcon,
  DollarIcon,
  LineChartIcon,
  ListIcon,
  RobotIcon,
  WalletIcon,
} from '@/components/ui/icons';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TokenIcon } from '@/components/token-icon';
import {
  fetchTradingBot,
  fetchTradingBotStats,
  fetchTradingBots,
  fetchWatchlist,
  fetchWatchlistGroups,
} from '@/lib/api';
import { formatPct, formatPrice, formatSignedUsd, formatUsd, formatUsdCompact } from '@/lib/format';
import { Decimal } from 'decimal.js';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { Asset, PortfolioTokenSummary, WatchlistEntry } from '@nexter/contracts';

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

function PercentScale({ percent }: { percent: number | null }) {
  const value = Number.isFinite(percent ?? NaN) ? (percent as number) : 0;
  const ratio = Math.min(Math.abs(value), 100) / 100;
  const lossWidth = value < 0 ? ratio * 50 : 0;
  const profitWidth = value > 0 ? ratio * 50 : 0;
  const rawMarker = value < 0 ? 50 - lossWidth : 50 + profitWidth;
  const marker = Math.min(97, Math.max(3, rawMarker));
  const label = `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
  const tone = value < 0 ? 'text-negative' : value > 0 ? 'text-positive' : 'text-zinc-500';
  const dividerTone = value < 0 ? 'bg-negative' : value > 0 ? 'bg-positive' : 'bg-zinc-500';

  return (
    <div className="mt-6">
      <div className="relative h-3 rounded-full border border-zinc-300 bg-zinc-100">
        <span
          className="absolute right-1/2 top-0 h-full rounded-l-full bg-negative"
          style={{ width: `${lossWidth}%` }}
        />
        <span
          className="absolute left-1/2 top-0 h-full rounded-r-full bg-positive"
          style={{ width: `${profitWidth}%` }}
        />
        <span
          aria-hidden
          className={`absolute -top-1 bottom-[-4px] left-1/2 z-10 w-px -translate-x-1/2 ${dividerTone}`}
        />
        <span
          className={`absolute -top-5 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-medium ${tone}`}
          style={{ left: `${marker}%` }}
        >
          {label}
        </span>
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-zinc-400">
        <span>Убыток</span>
        <span>Прибыль</span>
      </div>
    </div>
  );
}

interface TradingMetric {
  key: string;
  label: string;
  value: ReactNode;
  iconName: string;
  icon: ReactNode;
  hint?: ReactNode;
}

function TradingMetricBlock({ metric }: { metric: TradingMetric }) {
  return (
    <div
      data-metric-block
      className="flex min-h-[74px] flex-col items-end justify-center rounded-xl bg-zinc-50 px-3 py-2.5 text-right"
    >
      <div className="flex items-center justify-end gap-1.5">
        <span className="text-[10px] leading-tight text-zinc-500">{metric.label}</span>
        <span data-icon={metric.iconName} className="shrink-0 text-zinc-400">
          {metric.icon}
        </span>
      </div>
      <div className="mt-1 max-w-full font-mono text-[14px] font-medium tabular-nums text-zinc-800">
        {metric.value}
      </div>
      {metric.hint ? <div className="mt-0.5 text-[10px]">{metric.hint}</div> : null}
    </div>
  );
}

export function TradingStatsGrid({ metrics }: { metrics: TradingMetric[] }) {
  return (
    <div className="mt-5 grid grid-cols-3 gap-2">
      {metrics.map((metric) => (
        <TradingMetricBlock key={metric.key} metric={metric} />
      ))}
    </div>
  );
}

function TokenChip({ asset }: { asset: Asset }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-600">
      <TokenIcon logoUrl={asset.logoUrl} symbol={asset.symbol} className="h-4 w-4 text-[6px]" />
      {asset.symbol}
    </span>
  );
}

export function TradingPnlCard({
  summaries,
  cashUsd,
  depositsUsd,
  closedPnl24hUsd,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
  depositsUsd: string;
  closedPnl24hUsd: string;
}) {
  const invested = sumUsd(summaries.map((item) => item.investedUsd));
  const currentValue = sumUsd(summaries.map((item) => item.currentValueUsd));
  const positive = sumUsd(summaries.map((item) => item.positiveUnrealizedUsd));
  const negative = sumUsd(summaries.map((item) => item.negativeUnrealizedUsd));
  const total = new Decimal(positive).minus(negative).toFixed(2);
  const totalNumber = Number(total);
  const capital = new Decimal(cashUsd).plus(currentValue).toFixed(2);
  const deposits = new Decimal(depositsUsd || '0');
  const capitalDiff = deposits.gt(0)
    ? new Decimal(capital).div(deposits).minus(1).mul(100).toFixed(2)
    : null;
  const pnlPercent = new Decimal(invested).gt(0)
    ? new Decimal(total).div(invested).mul(100).toNumber()
    : 0;
  const activeTokens = summaries.filter((item) => item.openOrdersCount > 0);
  const daily = new Decimal(closedPnl24hUsd || '0');
  const capitalDiffTone =
    capitalDiff === null
      ? 'text-zinc-400'
      : new Decimal(capitalDiff).lt(0)
        ? 'text-negative'
        : new Decimal(capitalDiff).gt(0)
          ? 'text-positive'
          : 'text-zinc-400';

  return (
    <Card className="flex min-h-[340px] h-full flex-col p-5">
      <PanelHeader title="Ручная торговля" />
      <div className="mt-2 flex items-start justify-between gap-4">
        <div
          className={`font-mono text-4xl font-semibold tracking-tight tabular-nums ${
            totalNumber < 0 ? 'text-negative' : totalNumber > 0 ? 'text-positive' : 'text-zinc-800'
          }`}
        >
          {formatSignedUsd(total)}
        </div>
        <div className="-mt-1 text-right">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">PL за сегодня</div>
          <div
            data-testid="pl-today-manual"
            title="Закрытые сделки за последние 24 часа"
            className={`font-mono text-2xl font-semibold tabular-nums ${
              daily.lt(0) ? 'text-negative' : daily.gt(0) ? 'text-positive' : 'text-zinc-800'
            }`}
          >
            {formatSignedUsd(daily.toFixed(2))}
          </div>
        </div>
      </div>

      <PercentScale percent={pnlPercent} />

      <TradingStatsGrid
        metrics={[
          {
            key: 'pnl',
            label: 'Текущий плюс / минус',
            iconName: 'calculator',
            icon: <CalculatorIcon className="h-3.5 w-3.5" />,
            value: (
              <span className="flex flex-col items-end leading-tight">
                <span className="text-positive">{formatSignedUsd(positive)}</span>
                <span className="text-negative">
                  {formatSignedUsd(new Decimal(negative).neg().toFixed(2))}
                </span>
              </span>
            ),
          },
          {
            key: 'invested',
            label: 'Инвестиции',
            iconName: 'coins',
            icon: <CoinsIcon className="h-3.5 w-3.5" />,
            value: formatUsd(invested),
          },
          {
            key: 'value',
            label: 'Текущая стоимость',
            iconName: 'line-chart',
            icon: <LineChartIcon className="h-3.5 w-3.5" />,
            value: formatUsd(currentValue),
          },
          {
            key: 'cash',
            label: 'Свободные стейблы',
            iconName: 'dollar',
            icon: <DollarIcon className="h-3.5 w-3.5" />,
            value: formatUsd(cashUsd),
          },
          {
            key: 'deposits',
            label: 'Общие инвестиции',
            iconName: 'coin-stacks',
            icon: <CoinStacksIcon className="h-3.5 w-3.5" />,
            value: formatUsd(deposits.toFixed(2)),
          },
          {
            key: 'capital',
            label: 'Капитал',
            iconName: 'wallet',
            icon: <WalletIcon className="h-3.5 w-3.5" />,
            value: formatUsd(capital),
            hint: (
              <span className={capitalDiffTone}>
                {capitalDiff !== null ? `${formatPct(capitalDiff)} к пополнению` : '—'}
              </span>
            ),
          },
        ]}
      />

      <div className="mt-auto border-t border-zinc-100 pt-4">
        <div className="text-[11px] text-zinc-500">Токены в текущих сделках</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {activeTokens.length === 0 ? (
            <span className="text-xs text-zinc-400">Нет</span>
          ) : (
            activeTokens
              .slice(0, 8)
              .map((item) => <TokenChip key={item.asset.id} asset={item.asset} />)
          )}
          {activeTokens.length > 8 ? (
            <span className="px-1 text-[11px] text-zinc-400">+{activeTokens.length - 8}</span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export function handleMarketRowKeyDown(
  event: {
    key: string;
    target: unknown;
    currentTarget: unknown;
    preventDefault: () => void;
  },
  onOpen: () => void,
): void {
  if (event.target !== event.currentTarget) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  onOpen();
}

export function MarketTokenRow({
  entry,
  onOpen,
  onBuy,
}: {
  entry: WatchlistEntry;
  onOpen: () => void;
  onBuy?: (entry: WatchlistEntry) => void;
}) {
  const value = entry.change24hPct;
  const positive = value !== null && new Decimal(value).gte(0);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => handleMarketRowKeyDown(event, onOpen)}
      className="grid cursor-pointer grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] items-center gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--positive)]"
    >
      <div className="flex min-w-0 items-center gap-2">
        <TokenIcon
          logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
          symbol={entry.asset.symbol}
          className="h-7 w-7 shrink-0 text-[8px]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-zinc-800">
              {entry.asset.symbol}
            </span>
            {onBuy ? (
              <Button
                variant="info"
                data-testid={`market-buy-${entry.asset.symbol}`}
                className="h-7 shrink-0 px-2 text-[11px]"
                onClick={(event) => {
                  event.stopPropagation();
                  onBuy(entry);
                }}
              >
                Купить
              </Button>
            ) : null}
          </div>
          <div className="truncate text-[10px] text-zinc-500">
            {entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}
          </div>
        </div>
      </div>
      <div
        className={`text-center font-mono text-sm tabular-nums ${
          positive ? 'text-positive' : 'text-negative'
        }`}
      >
        {formatPct(value)}
      </div>
      <div className="truncate text-right font-mono text-sm tabular-nums text-zinc-700">
        {formatPrice(entry.priceUsd)}
      </div>
    </div>
  );
}

export function MarketTodayCard({
  onOpen,
  onBuy,
}: {
  onOpen: (entry: WatchlistEntry) => void;
  onBuy?: (entry: WatchlistEntry) => void;
}) {
  const [side, setSide] = useState<'gainers' | 'losers'>('gainers');
  const market = useQuery({
    queryKey: ['overview-market'],
    queryFn: () => fetchWatchlist(false),
    staleTime: 60_000,
  });
  const groups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });
  const defaultGroupId = groups.data?.groups.find((group) => group.isDefault)?.id ?? null;

  const rows = useMemo(() => {
    const entries = (market.data?.data ?? []).filter(
      (item) =>
        item.change24hPct !== null &&
        defaultGroupId !== null &&
        (item.groupId === defaultGroupId || item.groupIds.includes(defaultGroupId)),
    );
    const filtered = entries.filter((item) =>
      side === 'gainers' ? Number(item.change24hPct) >= 0 : Number(item.change24hPct) < 0,
    );
    return [...filtered]
      .sort((left, right) =>
        side === 'gainers'
          ? Number(right.change24hPct) - Number(left.change24hPct)
          : Number(left.change24hPct) - Number(right.change24hPct),
      )
      .slice(0, 7);
  }, [market.data, defaultGroupId, side]);

  return (
    <Card className="flex h-full flex-col p-5">
      <PanelHeader
        title="Рынок сегодня"
        actions={
          <SegmentedControl
            value={side}
            onChange={setSide}
            options={[
              { value: 'gainers', label: 'Растущие' },
              { value: 'losers', label: 'Падающие' },
            ]}
            ariaLabel="Рынок сегодня"
            size="sm"
          />
        }
      />
      <div className="mt-2 flex-1 divide-y divide-zinc-100">
        {market.isPending || groups.isPending ? (
          <div className="py-6 text-center text-xs text-zinc-400">Загружаю…</div>
        ) : rows.length === 0 ? (
          <div className="py-6 text-center text-xs text-zinc-400">Нет данных</div>
        ) : (
          rows.map((entry) => (
            <MarketTokenRow
              key={entry.id}
              entry={entry}
              onOpen={() => onOpen(entry)}
              onBuy={onBuy}
            />
          ))
        )}
      </div>
    </Card>
  );
}

export function BotsPnlCard() {
  const bots = useQuery({
    queryKey: ['trading-bots', 'today', 'overview'],
    queryFn: () => fetchTradingBots(false, 'today'),
    staleTime: 60_000,
  });
  const dailyStats = useQuery({
    queryKey: ['trading-bot-stats', '24h', 'overview'],
    queryFn: () => fetchTradingBotStats('24h'),
    staleTime: 60_000,
  });

  const allBots = bots.data?.data ?? [];
  const botsWithPositions = allBots.filter((bot) => bot.stats.openPositions > 0);
  const botDetails = useQueries({
    queries: botsWithPositions.map((bot) => ({
      queryKey: ['bot-overview', bot.id],
      queryFn: () => fetchTradingBot(bot.id),
      staleTime: 60_000,
    })),
  });

  const positions = useMemo(
    () => botDetails.flatMap((detail) => detail.data?.positions ?? []),
    [botDetails],
  );
  const positionAssets = useMemo(() => {
    const byId = new Map<string, Asset>();
    for (const position of positions) byId.set(position.asset.id, position.asset);
    return [...byId.values()];
  }, [positions]);

  const invested = sumUsd(positions.map((position) => position.costBasisUsd));
  const currentValue = sumUsd(
    positions.map((position) => position.valueUsd ?? position.costBasisUsd),
  );
  const pnlValues = positions
    .map((position) => position.unrealizedPnlUsd)
    .filter((value): value is string => value !== null);
  const positive = sumUsd(pnlValues.filter((value) => Number(value) > 0));
  const negative = sumUsd(
    pnlValues
      .filter((value) => Number(value) < 0)
      .map((value) => new Decimal(value).abs().toFixed(2)),
  );
  const total = new Decimal(positive).minus(negative).toFixed(2);
  const totalNumber = Number(total);
  const plPercent = new Decimal(invested).gt(0)
    ? new Decimal(total).div(invested).mul(100).toNumber()
    : 0;
  const activeBots = allBots.filter((bot) => bot.status === 'running').length;
  const openPositions = positions.length;
  const freeCash = sumUsd(allBots.map((bot) => bot.cashUsd));
  const daily = new Decimal(dailyStats.data?.plUsd ?? '0');

  return (
    <Card className="flex min-h-[340px] h-full flex-col p-5">
      <PanelHeader title="Автоматическая торговля" />
      <div className="mt-2 flex items-start justify-between gap-4">
        <div
          className={`font-mono text-4xl font-semibold tracking-tight tabular-nums ${
            totalNumber < 0 ? 'text-negative' : totalNumber > 0 ? 'text-positive' : 'text-zinc-800'
          }`}
        >
          {formatSignedUsd(total)}
        </div>
        <div className="-mt-1 text-right">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">PL за сегодня</div>
          <div
            data-testid="pl-today-bots"
            title="Закрытые сделки за последние 24 часа"
            className={`font-mono text-2xl font-semibold tabular-nums ${
              daily.lt(0) ? 'text-negative' : daily.gt(0) ? 'text-positive' : 'text-zinc-800'
            }`}
          >
            {formatSignedUsd(daily.toFixed(2))}
          </div>
        </div>
      </div>

      <PercentScale percent={plPercent} />

      <TradingStatsGrid
        metrics={[
          {
            key: 'pnl',
            label: 'Текущий плюс / минус',
            iconName: 'calculator',
            icon: <CalculatorIcon className="h-3.5 w-3.5" />,
            value: (
              <span className="flex flex-col items-end leading-tight">
                <span className="text-positive">{formatSignedUsd(positive)}</span>
                <span className="text-negative">
                  {formatSignedUsd(new Decimal(negative).neg().toFixed(2))}
                </span>
              </span>
            ),
          },
          {
            key: 'invested',
            label: 'Инвестиции',
            iconName: 'coins',
            icon: <CoinsIcon className="h-3.5 w-3.5" />,
            value: formatUsd(invested),
          },
          {
            key: 'value',
            label: 'Текущая стоимость',
            iconName: 'line-chart',
            icon: <LineChartIcon className="h-3.5 w-3.5" />,
            value: formatUsd(currentValue),
          },
          {
            key: 'cash',
            label: 'Свободные стейблы',
            iconName: 'dollar',
            icon: <DollarIcon className="h-3.5 w-3.5" />,
            value: formatUsd(freeCash),
          },
          {
            key: 'orders',
            label: 'Активные ордера',
            iconName: 'orders',
            icon: <ListIcon className="h-3.5 w-3.5" />,
            value: String(openPositions),
          },
          {
            key: 'robots',
            label: 'Запущенные роботы',
            iconName: 'robot',
            icon: <RobotIcon className="h-3.5 w-3.5" />,
            value: String(activeBots),
          },
        ]}
      />

      <div className="mt-auto border-t border-zinc-100 pt-4">
        <div className="text-[11px] text-zinc-500">Токены в сделках роботов</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {positionAssets.length === 0 ? (
            <span className="text-xs text-zinc-400">Нет</span>
          ) : (
            positionAssets.slice(0, 6).map((asset) => <TokenChip key={asset.id} asset={asset} />)
          )}
          {positionAssets.length > 6 ? (
            <span className="px-1 text-[11px] text-zinc-400">+{positionAssets.length - 6}</span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export function TradingOverviewCards({
  summaries,
  cashUsd,
  depositsUsd,
  closedPnl24hUsd,
  onOpenMarketToken,
  onBuy,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
  depositsUsd: string;
  closedPnl24hUsd: string;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
  onBuy: (entry: WatchlistEntry) => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <TradingPnlCard
        summaries={summaries}
        cashUsd={cashUsd}
        depositsUsd={depositsUsd}
        closedPnl24hUsd={closedPnl24hUsd}
      />
      <MarketTodayCard onOpen={onOpenMarketToken} onBuy={onBuy} />
      <BotsPnlCard />
    </div>
  );
}
