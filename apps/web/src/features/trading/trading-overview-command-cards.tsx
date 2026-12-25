import { Card } from '@/components/ui/card';
import { CalculatorIcon, ChevronRightIcon, RobotIcon } from '@/components/ui/icons';
import { OmIcon } from '@/components/ui/om-icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TokenIcon } from '@/components/token-icon';
import {
  formatPct,
  formatPrice,
  formatRatio,
  formatSignedUsd,
  formatUsd,
  formatUsdCompact,
  pluralizeRu,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSignalDesign } from '@/lib/design';
import { Decimal } from 'decimal.js';
import { useMemo, useState, type ReactNode } from 'react';
import type { Asset, WatchlistEntry } from '@nexter/contracts';
import type { CommandBotsSummary, CommandPortfolioSummary } from './trading-overview-command-model';
import { handleMarketRowKeyDown, marketTodayRows, type MarketSide } from './trading-overview-cards';

function commandTone(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return '';
  return number > 0 ? 'text-positive' : 'text-negative';
}

function PlusGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('h-4 w-4', className)} fill="none">
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function CommandTokenChip({ asset }: { asset: Asset }) {
  return (
    <span className="ui2-token-chip toc-token-chip">
      <TokenIcon logoUrl={asset.logoUrl} symbol={asset.symbol} className="h-4 w-4 text-[6px]" />
      {asset.symbol}
    </span>
  );
}

export function CommandCardHeader({
  icon,
  tone,
  title,
  subtitle,
  action,
}: {
  icon: ReactNode;
  tone: 'primary' | 'neutral' | 'success';
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ui2-panel-header toc-card-head">
      <div className="toc-card-title-wrap">
        <span className={cn('toc-icon-tile', `toc-icon-tile--${tone}`)}>{icon}</span>
        <div className="toc-card-title-text">
          <div className="toc-card-title">{title}</div>
          {subtitle ? <div className="toc-card-sub">{subtitle}</div> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="toc-link" href={href}>
      {children}
      <ChevronRightIcon className="h-3.5 w-3.5" />
    </a>
  );
}

export function CommandTradingCard({ summary }: { summary: CommandPortfolioSummary }) {
  const subtitle = `${summary.activeTokenCount} ${pluralizeRu(
    summary.activeTokenCount,
    'позиция',
    'позиции',
    'позиций',
  )} · ${summary.activeOrdersCount} ${pluralizeRu(
    summary.activeOrdersCount,
    'ордер',
    'ордера',
    'ордеров',
  )}`;
  const capitalDiffTone =
    summary.capitalDiff === null
      ? 'text-zinc-500'
      : new Decimal(summary.capitalDiff).lt(0)
        ? 'text-negative'
        : new Decimal(summary.capitalDiff).gt(0)
          ? 'text-positive'
          : 'text-zinc-500';

  return (
    <Card className="toc-card st-card st-card--ice toc-summary-card toc-trading-card toc-summary-card--manual">
      <CommandCardHeader
        icon={<CalculatorIcon className="h-[18px] w-[18px]" />}
        tone="primary"
        title="Ручная торговля"
        subtitle={subtitle}
        action={<CardLink href="/trading/orders">Ордера</CardLink>}
      />
      <div className="toc-panel-hero">
        <div className="toc-hero-main">
          <div className="toc-eyebrow">PL ручной торговли</div>
          <div className="toc-hero-line">
            <span className={cn('toc-big-pl', commandTone(summary.total))}>
              {formatSignedUsd(summary.total)}
            </span>
            <span
              className={cn(
                'toc-pl-pill',
                summary.pnlPercent < 0
                  ? 'toc-pl-pill--negative'
                  : summary.pnlPercent > 0
                    ? 'toc-pl-pill--positive'
                    : undefined,
              )}
            >
              {formatPct(summary.pnlPercent.toFixed(2))}
            </span>
          </div>
        </div>
        <div className="toc-today-box">
          <span>PL за сегодня</span>
          <b
            data-testid="pl-today-manual"
            title="Закрытые сделки за сегодня"
            className={commandTone(summary.daily)}
          >
            {formatSignedUsd(summary.daily)}
          </b>
        </div>
      </div>

      <div className="toc-stat-strip toc-stat-strip--3">
        <div data-metric-block className="toc-stat-cell">
          <span>Текущий +/−</span>
          <b className="toc-stat-split">
            <span className="text-positive">{formatSignedUsd(summary.positive)}</span>
            <span className="text-negative">
              {formatSignedUsd(new Decimal(summary.negative).neg().toFixed(2))}
            </span>
          </b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Инвестиции</span>
          <b>{formatUsd(summary.invested)}</b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Стоимость</span>
          <b>{formatUsd(summary.currentValue)}</b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Свободные стейблы</span>
          <b>{formatUsd(summary.cashUsd)}</b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Общие инвестиции</span>
          <b>{formatUsd(summary.deposits)}</b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Активных ордеров</span>
          <b>{summary.activeOrdersCount}</b>
        </div>
      </div>

      <div className="toc-summary-foot toc-card-foot">
        <div className="toc-token-list">
          {summary.activeTokens.length === 0 ? (
            <span className="toc-muted">Нет активных позиций</span>
          ) : (
            summary.activeTokens
              .slice(0, 8)
              .map((asset) => <CommandTokenChip key={asset.id} asset={asset} />)
          )}
          {summary.activeTokens.length > 8 ? (
            <span className="toc-muted">+{summary.activeTokens.length - 8}</span>
          ) : null}
        </div>
        <div className="toc-capital-line" role="group" aria-label="Капитал и пополнения">
          <div className="toc-capital-fact">
            <span className="toc-capital-icon toc-capital-icon--primary" aria-hidden="true">
              <OmIcon name="wallet" />
            </span>
            <span className="toc-capital-copy">
              <span className="toc-capital-label">Капитал</span>
              <span className="toc-capital-value-row">
                <b className="toc-capital-value">{formatUsd(summary.capital)}</b>
                {summary.capitalDiff !== null ? (
                  <span
                    className={cn('toc-capital-delta', capitalDiffTone)}
                    title="Разница капитала к сумме пополнений"
                  >
                    {formatPct(summary.capitalDiff)} к пополнению
                  </span>
                ) : null}
              </span>
            </span>
          </div>
          <div className="toc-capital-fact">
            <span className="toc-capital-icon" aria-hidden="true">
              <OmIcon name="deposit" />
            </span>
            <span className="toc-capital-copy">
              <span className="toc-capital-label">Пополнено</span>
              <b className="toc-capital-value">{formatUsd(summary.deposits)}</b>
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function CommandBotsCard({
  summary,
  loading = false,
}: {
  summary: CommandBotsSummary;
  loading?: boolean;
}) {
  const signal = useSignalDesign();
  const botCount = summary.bots.length;
  const subtitle = `${botCount} ${pluralizeRu(
    botCount,
    'робот',
    'робота',
    'роботов',
  )} · ${summary.openPositions} ${pluralizeRu(
    summary.openPositions,
    'позиция',
    'позиции',
    'позиций',
  )}`;
  const budgetUsed = Math.min(100, Math.max(0, summary.budgetUsedPct));
  const botBarMax = Math.max(
    1,
    ...summary.bots.slice(0, 4).map((bot) => Math.abs(Number(bot.todayStats.plUsd) || 0)),
  );
  const profitFactorTone =
    summary.profitFactor === null
      ? undefined
      : new Decimal(summary.profitFactor).gte(1)
        ? 'toc-pl-pill--positive'
        : 'toc-pl-pill--negative';

  return (
    <Card
      className="toc-card st-card st-card--lav toc-summary-card toc-bots-card toc-summary-card--bots"
      aria-busy={loading || undefined}
    >
      <CommandCardHeader
        icon={<RobotIcon className="h-[18px] w-[18px]" />}
        tone="neutral"
        title="Автоматическая торговля"
        subtitle={subtitle}
        action={<CardLink href="/trading/robots">Роботы</CardLink>}
      />
      <div className="toc-panel-hero">
        <div className="toc-hero-main">
          <div className="toc-eyebrow">PL за сегодня</div>
          <div className="toc-hero-line">
            <span
              data-testid="pl-today-bots"
              title="Закрытые сделки за сегодня"
              className={cn('toc-big-pl', commandTone(summary.daily))}
            >
              {formatSignedUsd(summary.daily)}
            </span>
            <span className={cn('toc-pl-pill', profitFactorTone)}>
              PF {formatRatio(summary.profitFactor)}
            </span>
          </div>
          <div className="toc-bots-total">
            PL всего{' '}
            <b className={commandTone(summary.allTime)}>{formatSignedUsd(summary.allTime)}</b>
          </div>
        </div>
        <div className="toc-today-box">
          <span>Капитал</span>
          <b>{formatUsd(summary.capital)}</b>
        </div>
      </div>

      {signal && summary.bots.length > 0 ? (
        <div className="st-bot-bars">
          {summary.bots.slice(0, 4).map((bot) => {
            const daily = Number(bot.todayStats.plUsd) || 0;
            const width = Math.max(6, Math.round((Math.abs(daily) / botBarMax) * 100));
            return (
              <div key={bot.id} className="st-bot-bar-row">
                <span className="st-bot-bar-name">{bot.name}</span>
                <span className="st-bot-bar-track" aria-hidden="true">
                  <i
                    className={daily < 0 ? 'is-loss' : undefined}
                    style={{ width: `${daily === 0 ? 0 : width}%` }}
                  />
                </span>
                <span
                  className={cn(
                    'st-bot-bar-val',
                    daily > 0 ? 'st-pos' : daily < 0 ? 'st-neg' : undefined,
                  )}
                >
                  {formatSignedUsd(bot.todayStats.plUsd)}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="toc-budget">
        <div className="toc-budget-head">
          <span>В позициях из бюджета</span>
          <span>
            {formatUsd(summary.positionsValue)} / {formatUsd(summary.budget)}
          </span>
        </div>
        <div className="toc-budget-track" aria-hidden="true">
          <i style={{ width: `${budgetUsed}%` }} />
        </div>
      </div>

      <div className="toc-stat-strip toc-stat-strip--4">
        <div data-metric-block className="toc-stat-cell">
          <span>Текущий +/−</span>
          <b className="toc-stat-split">
            <span className="text-positive">{formatSignedUsd(summary.positive)}</span>
            <span className="text-negative">
              {formatSignedUsd(new Decimal(summary.negative).neg().toFixed(2))}
            </span>
          </b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Инвестиции</span>
          <b>{formatUsd(summary.invested)}</b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Стоимость</span>
          <b>{formatUsd(summary.currentValue)}</b>
        </div>
        <div data-metric-block className="toc-stat-cell">
          <span>Свободные стейблы</span>
          <b>{formatUsd(summary.freeCash)}</b>
        </div>
      </div>

      <div className="toc-summary-foot toc-card-foot">
        <div className="toc-token-list">
          {summary.positionAssets.length === 0 ? (
            <span className="toc-muted">Нет открытых позиций</span>
          ) : (
            summary.positionAssets
              .slice(0, 8)
              .map((asset) => <CommandTokenChip key={asset.id} asset={asset} />)
          )}
          {summary.positionAssets.length > 8 ? (
            <span className="toc-muted">+{summary.positionAssets.length - 8}</span>
          ) : null}
        </div>
        <div className="toc-inline-facts">
          <span data-metric-block>
            Активных ордеров <b>{summary.openPositions}</b>
          </span>
          <span data-metric-block>
            Роботов в работе <b>{summary.activeBots}</b>
          </span>
        </div>
      </div>
    </Card>
  );
}

export function CommandMarketRow({
  entry,
  onOpen,
  onBuy,
}: {
  entry: WatchlistEntry;
  onOpen: () => void;
  onBuy: (entry: WatchlistEntry) => void;
}) {
  const value = entry.change24hPct;
  const positive = value !== null && new Decimal(value).gte(0);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => handleMarketRowKeyDown(event, onOpen)}
      className="ui2-market-row toc-market-row toc-market-tile"
    >
      <div className="toc-market-tile-top">
        <div className="toc-market-id">
          <TokenIcon
            logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
            symbol={entry.asset.symbol}
            className="h-8 w-8 shrink-0 text-[9px]"
          />
          <div className="min-w-0">
            <div className="toc-market-symbol">{entry.asset.symbol}</div>
            <div
              className="toc-market-cap"
              title={
                entry.marketCapUsd
                  ? `Капитализация ${formatUsdCompact(entry.marketCapUsd)}`
                  : undefined
              }
            >
              {entry.asset.name}
            </div>
          </div>
        </div>
        <button
          type="button"
          aria-label={`Купить ${entry.asset.symbol} на рынке`}
          title={`Купить ${entry.asset.symbol}`}
          className="toc-market-buy"
          onClick={(event) => {
            event.stopPropagation();
            onBuy(entry);
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <PlusGlyph className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="toc-market-tile-main">
        <span className="toc-market-price" title={formatPrice(entry.priceUsd)}>
          {formatPrice(entry.priceUsd)}
        </span>
        <span className={cn('toc-market-change', positive ? 'text-positive' : 'text-negative')}>
          {formatPct(value)}
        </span>
      </div>
    </div>
  );
}

export function CommandMarketCard({
  entries,
  defaultGroupId,
  isLoading,
  isError = false,
  onRetry,
  onOpen,
  onBuy,
}: {
  entries: readonly WatchlistEntry[];
  defaultGroupId: string | null;
  isLoading: boolean;
  isError?: boolean;
  onRetry?: () => void;
  onOpen: (entry: WatchlistEntry) => void;
  onBuy: (entry: WatchlistEntry) => void;
}) {
  const [side, setSide] = useState<MarketSide>('gainers');
  const rows = useMemo(
    () => marketTodayRows(entries, side, defaultGroupId),
    [entries, defaultGroupId, side],
  );

  let body: ReactNode;
  if (isLoading) {
    body = <div className="toc-market-state">Загружаю…</div>;
  } else if (isError) {
    body = (
      <div className="toc-market-state toc-market-state--error">
        <span>Не удалось загрузить рынок</span>
        {onRetry ? (
          <button type="button" className="toc-inline-action" onClick={onRetry}>
            Повторить
          </button>
        ) : null}
      </div>
    );
  } else if (rows.length === 0) {
    body = <div className="toc-market-state">Нет данных</div>;
  } else {
    body = rows.map((entry) => (
      <CommandMarketRow key={entry.id} entry={entry} onOpen={() => onOpen(entry)} onBuy={onBuy} />
    ));
  }

  return (
    <Card className="toc-card toc-summary-card toc-market-card toc-summary-card--market">
      <CommandCardHeader
        icon={<OmIcon name="trending" className="h-[18px] w-[18px]" />}
        tone="success"
        title="Рынок сегодня"
        subtitle="Топ-7 из Избранного · быстрый вход в ордер по «+»"
        action={
          <div className="toc-market-actions">
            <SegmentedControl
              value={side}
              onChange={setSide}
              options={[
                { value: 'gainers', label: 'Растущие' },
                { value: 'losers', label: 'Падающие' },
              ]}
              ariaLabel="Рынок сегодня"
              size="sm"
              tone={side === 'losers' ? 'rose' : 'sky'}
            />
            <CardLink href="/trading/tokens">Все токены</CardLink>
          </div>
        }
      />
      <div
        className={cn(
          'toc-market-tape',
          (isLoading || isError || rows.length === 0) && 'toc-market-tape--state',
        )}
      >
        {body}
      </div>
    </Card>
  );
}
