import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

function PnlBadge({ value, labels }: { value: number; labels: [string, string, string] }) {
  const positive = value > 0;
  const negative = value < 0;
  return (
    <span
      className={`rounded-md px-2 py-1 text-[11px] font-medium ${
        positive
          ? 'bg-sky-50 text-sky-600'
          : negative
            ? 'bg-rose-50 text-rose-700'
            : 'bg-zinc-100 text-zinc-600'
      }`}
    >
      {positive ? labels[0] : negative ? labels[1] : labels[2]}
    </span>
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
  const tone = value < 0 ? 'text-rose-600' : value > 0 ? 'text-[#0284c7]' : 'text-zinc-500';
  const dividerTone = value < 0 ? 'bg-[#e11d48]' : value > 0 ? 'bg-[#0284c7]' : 'bg-zinc-500';

  return (
    <div className="mt-6">
      <div className="relative h-3 rounded-full border border-zinc-300 bg-zinc-100">
        <span
          className="absolute right-1/2 top-0 h-full rounded-l-full bg-[#e11d48]"
          style={{ width: `${lossWidth}%` }}
        />
        <span
          className="absolute left-1/2 top-0 h-full rounded-r-full bg-[#0284c7]"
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

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div>
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div
        className={`mt-1 font-mono text-[15px] font-medium tabular-nums ${tone ?? 'text-zinc-800'}`}
      >
        {value}
      </div>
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
  const capital = new Decimal(cashUsd).plus(currentValue).toFixed(2);
  const totalFunds = new Decimal(cashUsd).plus(invested);
  const capitalDiff = totalFunds.gt(0)
    ? new Decimal(capital).div(totalFunds).minus(1).mul(100).toFixed(2)
    : null;
  const pnlPercent = new Decimal(invested).gt(0)
    ? new Decimal(total).div(invested).mul(100).toNumber()
    : 0;
  const activeOrders = summaries.reduce((count, item) => count + item.openOrdersCount, 0);
  const activeTokens = summaries.filter((item) => item.openOrdersCount > 0);

  return (
    <Card className="flex h-full flex-col p-5">
      <PanelHeader
        title="Текущий P&L по всем сделкам"
        actions={<PnlBadge value={totalNumber} labels={['В плюсе', 'В убытке', 'Без P&L']} />}
      />

      <div className="mt-2 flex items-start justify-between gap-4">
        <div
          className={`font-mono text-4xl font-semibold tracking-tight tabular-nums ${
            totalNumber < 0
              ? 'text-[#e11d48]'
              : totalNumber > 0
                ? 'text-[#0284c7]'
                : 'text-zinc-800'
          }`}
        >
          {formatSignedUsd(total)}
        </div>
        <div className="-mt-1 text-right">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">Капитал</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-zinc-800">
            {formatUsd(capital)}
          </div>
          <div className="text-[10px] text-zinc-400">
            {capitalDiff !== null ? `${formatPct(capitalDiff)} к вложенному` : '—'}
          </div>
        </div>
      </div>

      <PercentScale percent={pnlPercent} />

      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4">
        <Stat label="Инвестировано" value={formatUsd(invested)} />
        <Stat label="Текущая стоимость" value={formatUsd(currentValue)} />
        <div className="col-span-2">
          <Stat
            label="Текущий плюс / минус"
            value={
              <span>
                <span className="text-[#0284c7]">{formatSignedUsd(positive)}</span>
                <span className="mx-1.5 text-zinc-300">/</span>
                <span className="text-[#be123c]">
                  {formatSignedUsd(new Decimal(negative).neg().toFixed(2))}
                </span>
              </span>
            }
          />
        </div>
        <Stat label="Свободные стейблы" value={formatUsd(cashUsd)} />
        <Stat label="Активных ордеров" value={String(activeOrders)} />
      </div>

      <div className="mt-auto border-t border-zinc-100 pt-3">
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

export function MarketTodayCard({
  onOpen,
  onBuy,
}: {
  onOpen: (entry: WatchlistEntry) => void;
  onBuy: (asset: Asset, marketPriceUsd: string | null) => void;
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
          rows.map((entry) => {
            const value = entry.change24hPct;
            const positive = value !== null && Number(value) >= 0;
            return (
              <div
                key={entry.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpen(entry)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onOpen(entry);
                  }
                }}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30"
              >
                <TokenIcon
                  logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
                  symbol={entry.asset.symbol}
                  className="h-7 w-7 shrink-0 text-[8px]"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-zinc-800">
                    {entry.asset.symbol}
                  </div>
                  <div className="flex min-w-0 items-center gap-1.5 text-[10px] text-zinc-500">
                    <span className="font-mono">{formatPrice(entry.priceUsd)}</span>
                    <span>·</span>
                    <span className="truncate">
                      Кап. {entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}
                    </span>
                  </div>
                </div>
                <div
                  className={`w-14 shrink-0 text-right font-mono text-xs tabular-nums ${
                    positive ? 'text-sky-600' : 'text-rose-600'
                  }`}
                >
                  {formatPct(value)}
                </div>
                <Button
                  variant="info"
                  className="h-7 shrink-0 px-2 text-[11px]"
                  onClick={(event) => {
                    event.stopPropagation();
                    onBuy(entry.asset, entry.priceUsd);
                  }}
                >
                  Купить
                </Button>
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

  const allBots = bots.data?.data ?? [];
  const botsWithPositions = allBots.filter((bot) => bot.stats.openPositions > 0);
  const botDetails = useQueries({
    queries: botsWithPositions.map((bot) => ({
      queryKey: ['bot-overview', bot.id],
      queryFn: () => fetchTradingBot(bot.id),
      staleTime: 60_000,
    })),
  });

  const positionAssets = useMemo(() => {
    const byId = new Map<string, Asset>();
    for (const detail of botDetails) {
      for (const position of detail.data?.positions ?? []) {
        byId.set(position.asset.id, position.asset);
      }
    }
    return [...byId.values()];
  }, [botDetails]);

  const runningBots = allBots.filter((bot) => bot.status === 'running').length;
  const inactiveBots = allBots.length - runningBots;
  const openPositions = allBots.reduce((count, bot) => count + bot.stats.openPositions, 0);
  const freeCash = sumUsd(allBots.map((bot) => bot.cashUsd));
  const positionsValue = sumUsd(allBots.map((bot) => bot.stats.positionsValueUsd));
  const plUsd = stats.data?.plUsd ?? '0';
  const totalNumber = Number(plUsd);
  const budget = stats.data?.budgetUsd ?? '0';
  const plPercent =
    stats.data?.plPct !== null && stats.data?.plPct !== undefined
      ? Number(stats.data.plPct)
      : Number(budget) > 0
        ? (totalNumber / Number(budget)) * 100
        : 0;

  return (
    <Card className="flex h-full flex-col p-5">
      <PanelHeader
        title="P&L роботов (сегодня)"
        actions={<PnlBadge value={totalNumber} labels={['В плюсе', 'В убытке', 'Без P&L']} />}
      />
      <div
        className={`mt-2 font-mono text-4xl font-semibold tracking-tight tabular-nums ${
          totalNumber > 0 ? 'text-[#0284c7]' : totalNumber < 0 ? 'text-[#e11d48]' : 'text-zinc-800'
        }`}
      >
        {stats.data ? formatSignedUsd(plUsd) : '—'}
      </div>
      <PercentScale percent={plPercent} />
      <div className="mt-1 text-center text-[11px] text-zinc-500">
        PF: <span className="font-mono text-zinc-700">{stats.data?.profitFactor ?? '—'}</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
        <Stat
          label="Активные / Неактивные"
          value={
            <span>
              <span className="text-[#0284c7]">{runningBots}</span>
              <span className="mx-1.5 text-zinc-300">/</span>
              <span className="text-[#e11d48]">{inactiveBots}</span>
            </span>
          }
        />
        <Stat
          label="Открытые / Закрыто сегодня"
          value={
            <span>
              {openPositions}
              <span className="mx-1.5 text-zinc-300">/</span>
              {stats.data?.closedTradesCount ?? 0}
            </span>
          }
        />
        <Stat label="Свободный кэш" value={formatUsd(freeCash)} />
        <Stat label="В позициях" value={formatUsd(positionsValue)} />
      </div>

      <div className="mt-auto border-t border-zinc-100 pt-3">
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
  onOpenMarketToken,
  onBuy,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
  onBuy: (asset: Asset, marketPriceUsd: string | null) => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <TradingPnlCard summaries={summaries} cashUsd={cashUsd} />
      <MarketTodayCard onOpen={onOpenMarketToken} onBuy={onBuy} />
      <BotsPnlCard />
    </div>
  );
}
