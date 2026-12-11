import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TokenIcon } from '@/components/token-icon';
import { fetchTradingBot, fetchTradingBots, fetchWatchlist, fetchWatchlistGroups } from '@/lib/api';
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
  depositsUsd,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
  depositsUsd: string;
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
  const activeOrders = summaries.reduce((count, item) => count + item.openOrdersCount, 0);
  const activeTokens = summaries.filter((item) => item.openOrdersCount > 0);

  return (
    <Card className="flex h-full flex-col p-5">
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
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">Капитал</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-zinc-800">
            {formatUsd(capital)}
          </div>
          <div
            className={`text-[10px] ${
              capitalDiff === null
                ? 'text-zinc-400'
                : Number(capitalDiff) < 0
                  ? 'text-negative'
                  : Number(capitalDiff) > 0
                    ? 'text-positive'
                    : 'text-zinc-400'
            }`}
          >
            {capitalDiff !== null ? `${formatPct(capitalDiff)} к пополнению` : '—'}
          </div>
        </div>
      </div>

      <PercentScale percent={pnlPercent} />

      <div className="mt-5 grid grid-cols-3 gap-x-4 gap-y-4">
        <Stat
          label="Текущий плюс / минус"
          value={
            <span>
              <span className="text-positive">{formatSignedUsd(positive)}</span>
              <span className="mx-1 text-zinc-300">/</span>
              <span className="text-negative">
                {formatSignedUsd(new Decimal(negative).neg().toFixed(2))}
              </span>
            </span>
          }
        />
        <Stat label="Инвестиции" value={formatUsd(invested)} />
        <Stat label="Текущая стоимость" value={formatUsd(currentValue)} />
        <Stat label="Свободные стейблы" value={formatUsd(cashUsd)} />
        <Stat label="Общие инвестиции" value={formatUsd(deposits.toFixed(2))} />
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

export function MarketTodayCard({ onOpen }: { onOpen: (entry: WatchlistEntry) => void }) {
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
                className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--positive)]"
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
                  <div className="truncate text-[10px] text-zinc-500">
                    {entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}
                  </div>
                </div>
                <div
                  className={`w-16 shrink-0 text-right font-mono text-sm tabular-nums ${
                    positive ? 'text-positive' : 'text-negative'
                  }`}
                >
                  {formatPct(value)}
                </div>
                <div className="w-20 shrink-0 truncate text-right font-mono text-sm tabular-nums text-zinc-700">
                  {formatPrice(entry.priceUsd)}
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

  return (
    <Card className="flex h-full flex-col p-5">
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
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">Инвестиции</div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-zinc-800">
            {formatUsd(invested)}
          </div>
        </div>
      </div>

      <PercentScale percent={plPercent} />

      <div className="mt-5 grid grid-cols-3 gap-x-4 gap-y-4">
        <Stat
          label="Текущий плюс / минус"
          value={
            <span>
              <span className="text-positive">{formatSignedUsd(positive)}</span>
              <span className="mx-1 text-zinc-300">/</span>
              <span className="text-negative">
                {formatSignedUsd(new Decimal(negative).neg().toFixed(2))}
              </span>
            </span>
          }
        />
        <Stat label="Инвестиции" value={formatUsd(invested)} />
        <Stat label="Текущая стоимость" value={formatUsd(currentValue)} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
        <Stat label="Свободные стейблы" value={formatUsd(freeCash)} />
        <Stat
          label="Активных ордеров / роботов"
          value={
            <span>
              <span className="text-positive">{openPositions}</span>
              <span className="mx-1 text-zinc-300">/</span>
              <span className="text-positive">{activeBots}</span>
            </span>
          }
        />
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
  depositsUsd,
  onOpenMarketToken,
}: {
  summaries: PortfolioTokenSummary[];
  cashUsd: string;
  depositsUsd: string;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <TradingPnlCard summaries={summaries} cashUsd={cashUsd} depositsUsd={depositsUsd} />
      <MarketTodayCard onOpen={onOpenMarketToken} />
      <BotsPnlCard />
    </div>
  );
}
