import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  CalculatorIcon,
  ChevronRightIcon,
  CoinStacksIcon,
  CoinsIcon,
  DollarIcon,
  LineChartIcon,
  ListIcon,
  RobotIcon,
  WalletIcon,
} from '@/components/ui/icons';
import { OmIcon } from '@/components/ui/om-icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TokenIcon } from '@/components/token-icon';
import {
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
  formatUsdCompact,
  pluralizeRu,
  pnlTone,
} from '@/lib/format';
import { cn } from '@/lib/utils';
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

function CommandScale({ percent }: { percent: number }) {
  const value = Number.isFinite(percent) ? percent : 0;
  const ratio = Math.min(Math.abs(value), 100) / 100;
  const halfWidth = ratio * 50;
  const lossWidth = value < 0 ? halfWidth : 0;
  const profitWidth = value > 0 ? halfWidth : 0;
  const rawMarker = value < 0 ? 50 - halfWidth : 50 + halfWidth;
  const marker = Math.min(97, Math.max(3, rawMarker));
  const label = `${value > 0 ? '+' : ''}${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}%`;
  const labelTone = value < 0 ? 'text-negative' : value > 0 ? 'text-positive' : 'text-zinc-500';
  const dividerTone = value < 0 ? 'bg-negative' : value > 0 ? 'bg-positive' : 'bg-zinc-400';

  return (
    <div className="toc-scale">
      <div className="toc-scale-track">
        <span className="toc-scale-fill toc-scale-fill--loss" style={{ width: `${lossWidth}%` }} />
        <span
          className="toc-scale-fill toc-scale-fill--profit"
          style={{ width: `${profitWidth}%` }}
        />
        <span aria-hidden className={cn('toc-scale-divider', dividerTone)} />
        <span className={cn('toc-scale-label', labelTone)} style={{ left: `${marker}%` }}>
          {label}
        </span>
      </div>
      <div className="toc-scale-legend">
        <span>Убыток</span>
        <span>Прибыль</span>
      </div>
    </div>
  );
}

interface CommandMetric {
  key: string;
  label: string;
  value: ReactNode;
  iconName: string;
  icon: ReactNode;
  hint?: ReactNode;
}

function CommandMetricBlock({ metric }: { metric: CommandMetric }) {
  return (
    <div data-metric-block className="toc-metric">
      <div className="toc-metric-label">
        <span data-icon={metric.iconName} className="toc-metric-icon">
          {metric.icon}
        </span>
        <span>{metric.label}</span>
      </div>
      <div className="toc-metric-value">{metric.value}</div>
      {metric.hint ? <div className="toc-metric-hint">{metric.hint}</div> : null}
    </div>
  );
}

function CommandMetricGrid({ metrics }: { metrics: CommandMetric[] }) {
  return (
    <div className="toc-metrics">
      {metrics.map((metric) => (
        <CommandMetricBlock key={metric.key} metric={metric} />
      ))}
    </div>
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

function ManualMetrics({ summary }: { summary: CommandPortfolioSummary }) {
  const capitalDiffTone =
    summary.capitalDiff === null
      ? 'text-zinc-500'
      : new Decimal(summary.capitalDiff).lt(0)
        ? 'text-negative'
        : new Decimal(summary.capitalDiff).gt(0)
          ? 'text-positive'
          : 'text-zinc-500';

  return (
    <CommandMetricGrid
      metrics={[
        {
          key: 'pnl',
          label: 'Текущий +/−',
          iconName: 'calculator',
          icon: <CalculatorIcon className="h-3.5 w-3.5" />,
          value: (
            <span className="toc-metric-split">
              <span className="text-positive">{formatSignedUsd(summary.positive)}</span>
              <span className="text-negative">
                {formatSignedUsd(new Decimal(summary.negative).neg().toFixed(2))}
              </span>
            </span>
          ),
        },
        {
          key: 'invested',
          label: 'Инвестиции',
          iconName: 'coins',
          icon: <CoinsIcon className="h-3.5 w-3.5" />,
          value: formatUsd(summary.invested),
        },
        {
          key: 'value',
          label: 'Стоимость',
          iconName: 'line-chart',
          icon: <LineChartIcon className="h-3.5 w-3.5" />,
          value: formatUsd(summary.currentValue),
        },
        {
          key: 'cash',
          label: 'Свободные стейблы',
          iconName: 'dollar',
          icon: <DollarIcon className="h-3.5 w-3.5" />,
          value: formatUsd(summary.cashUsd),
        },
        {
          key: 'deposits',
          label: 'Общие инвестиции',
          iconName: 'coin-stacks',
          icon: <CoinStacksIcon className="h-3.5 w-3.5" />,
          value: formatUsd(summary.deposits),
        },
        {
          key: 'capital',
          label: 'Капитал',
          iconName: 'wallet',
          icon: <WalletIcon className="h-3.5 w-3.5" />,
          value: formatUsd(summary.capital),
          hint: (
            <span className={capitalDiffTone}>
              {summary.capitalDiff !== null
                ? `${formatPct(summary.capitalDiff)} к пополнению`
                : '—'}
            </span>
          ),
        },
      ]}
    />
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

  return (
    <Card className="toc-card toc-summary-card toc-summary-card--manual">
      <CommandCardHeader
        icon={<CalculatorIcon className="h-[18px] w-[18px]" />}
        tone="primary"
        title="Ручная торговля"
        subtitle={subtitle}
        action={<CardLink href="/trading/orders">Ордера</CardLink>}
      />
      <div className="toc-summary-hero">
        <div className={cn('toc-big-pl', commandTone(summary.total))}>
          {formatSignedUsd(summary.total)}
        </div>
        <div className="toc-today-pl">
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
      <CommandScale percent={summary.pnlPercent} />
      <ManualMetrics summary={summary} />
      <div className="toc-summary-foot">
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
        <a className="toc-link" href="#trading-positions">
          К позициям
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </a>
      </div>
    </Card>
  );
}

function botStatusLabel(bot: CommandBotsSummary['bots'][number]): string {
  if (bot.status === 'running') return 'в работе';
  if (bot.status === 'draft') return 'черновик';
  return 'остановлен';
}

function botStatusTone(bot: CommandBotsSummary['bots'][number]): string {
  if (bot.status === 'running') return 'toc-bot-status--running';
  if (bot.status === 'draft') return 'toc-bot-status--draft';
  return 'toc-bot-status--stopped';
}

export function CommandBotsCard({
  summary,
  loading = false,
}: {
  summary: CommandBotsSummary;
  loading?: boolean;
}) {
  const bots = useMemo(
    () =>
      [...summary.bots].sort(
        (left, right) => Number(right.status === 'running') - Number(left.status === 'running'),
      ),
    [summary.bots],
  );
  const visibleBots = bots.slice(0, 2);
  const hiddenCount = bots.length - visibleBots.length;
  const subtitle = `${bots.length} ${pluralizeRu(
    bots.length,
    'робот',
    'робота',
    'роботов',
  )} · ${summary.openPositions} ${pluralizeRu(
    summary.openPositions,
    'позиция',
    'позиции',
    'позиций',
  )}`;

  return (
    <Card className="toc-card toc-summary-card toc-summary-card--bots">
      <CommandCardHeader
        icon={<RobotIcon className="h-[18px] w-[18px]" />}
        tone="neutral"
        title="Автоматическая торговля"
        subtitle={subtitle}
        action={<CardLink href="/trading/robots">Роботы</CardLink>}
      />
      <div className="toc-summary-hero">
        <div className={cn('toc-big-pl', commandTone(summary.total))}>
          {formatSignedUsd(summary.total)}
        </div>
        <div className="toc-today-pl">
          <span>PL за сегодня</span>
          <b
            data-testid="pl-today-bots"
            title="Закрытые сделки за сегодня"
            className={commandTone(summary.daily)}
          >
            {formatSignedUsd(summary.daily)}
          </b>
        </div>
      </div>
      <CommandScale percent={summary.pnlPercent} />
      <CommandMetricGrid
        metrics={[
          {
            key: 'pnl',
            label: 'Текущий +/−',
            iconName: 'calculator',
            icon: <CalculatorIcon className="h-3.5 w-3.5" />,
            value: (
              <span className="toc-metric-split">
                <span className="text-positive">{formatSignedUsd(summary.positive)}</span>
                <span className="text-negative">
                  {formatSignedUsd(new Decimal(summary.negative).neg().toFixed(2))}
                </span>
              </span>
            ),
          },
          {
            key: 'invested',
            label: 'Инвестиции',
            iconName: 'coins',
            icon: <CoinsIcon className="h-3.5 w-3.5" />,
            value: formatUsd(summary.invested),
          },
          {
            key: 'value',
            label: 'Стоимость',
            iconName: 'line-chart',
            icon: <LineChartIcon className="h-3.5 w-3.5" />,
            value: formatUsd(summary.currentValue),
          },
          {
            key: 'cash',
            label: 'Свободные стейблы',
            iconName: 'dollar',
            icon: <DollarIcon className="h-3.5 w-3.5" />,
            value: formatUsd(summary.freeCash),
          },
          {
            key: 'orders',
            label: 'Активные ордера',
            iconName: 'orders',
            icon: <ListIcon className="h-3.5 w-3.5" />,
            value: String(summary.openPositions),
          },
          {
            key: 'robots',
            label: 'Роботов в работе',
            iconName: 'robot',
            icon: <RobotIcon className="h-3.5 w-3.5" />,
            value: String(summary.activeBots),
          },
        ]}
      />
      <div className="toc-bot-rows" aria-busy={loading || undefined}>
        {loading ? (
          <div className="toc-bot-empty">Загружаю…</div>
        ) : visibleBots.length === 0 ? (
          <div className="toc-bot-empty">Роботов пока нет</div>
        ) : (
          visibleBots.map((bot) => (
            <div className="toc-bot-row" key={bot.id}>
              {bot.icon ? (
                <img src={bot.icon} alt="" className="toc-bot-avatar" />
              ) : (
                <span className="toc-bot-avatar toc-bot-avatar--fallback" aria-hidden="true">
                  <RobotIcon className="h-3.5 w-3.5" />
                </span>
              )}
              <span className="toc-bot-name" title={bot.name}>
                {bot.name}
                <small> · {bot.strategy.name}</small>
              </span>
              <span
                className={cn('toc-bot-pl', pnlTone(bot.todayStats.plUsd))}
                title="PL за сегодня"
              >
                {formatSignedUsd(bot.todayStats.plUsd)}
              </span>
              <span className={cn('toc-bot-status', botStatusTone(bot))}>
                <i aria-hidden />
                {botStatusLabel(bot)}
              </span>
            </div>
          ))
        )}
        {hiddenCount > 0 ? <div className="toc-bot-more">+{hiddenCount} ещё</div> : null}
      </div>
    </Card>
  );
}

export function MarketSparkline({
  points,
  positive,
}: {
  points: readonly WatchlistEntry['sparkline'][number][];
  positive: boolean;
}) {
  const parsed = points
    .map((point) => Number(point.priceUsd))
    .filter((value) => Number.isFinite(value));

  if (parsed.length < 2) {
    return (
      <span
        className="toc-spark toc-spark--empty"
        data-testid="market-sparkline"
        data-empty="true"
        aria-hidden="true"
      />
    );
  }

  const width = 60;
  const height = 26;
  const padding = 2.5;
  const min = Math.min(...parsed);
  const max = Math.max(...parsed);
  const span = max - min || 1;
  const step = (width - padding * 2) / (parsed.length - 1);
  const coordinates = parsed.map((value, index) => {
    const x = padding + index * step;
    const y =
      max === min ? height / 2 : height - padding - ((value - min) / span) * (height - padding * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const toneClass = positive ? 'toc-spark--positive' : 'toc-spark--negative';

  return (
    <span
      className={cn('toc-spark', toneClass)}
      data-testid="market-sparkline"
      data-empty="false"
      aria-hidden="true"
    >
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <polyline
          points={coordinates.join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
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
  const sparklinePositive =
    entry.sparkline.length > 1
      ? new Decimal(entry.sparkline.at(-1)?.priceUsd ?? '0').gte(
          new Decimal(entry.sparkline[0]?.priceUsd ?? '0'),
        )
      : positive;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => handleMarketRowKeyDown(event, onOpen)}
      className="ui2-market-row toc-market-row"
    >
      <div className="toc-market-id">
        <TokenIcon
          logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
          symbol={entry.asset.symbol}
          className="h-8 w-8 shrink-0 text-[9px]"
        />
        <div className="min-w-0">
          <div className="toc-market-symbol">{entry.asset.symbol}</div>
          <div className="toc-market-cap">
            {entry.marketCapUsd ? formatUsdCompact(entry.marketCapUsd) : '—'}
          </div>
        </div>
      </div>
      <MarketSparkline points={entry.sparkline} positive={sparklinePositive} />
      <div className={cn('toc-market-change', positive ? 'text-positive' : 'text-negative')}>
        {formatPct(value)}
      </div>
      <div className="toc-market-price" title={formatPrice(entry.priceUsd)}>
        {formatPrice(entry.priceUsd)}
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
    <Card className="toc-card toc-summary-card toc-summary-card--market">
      <CommandCardHeader
        icon={<OmIcon name="trending" className="h-[18px] w-[18px]" />}
        tone="success"
        title="Рынок сегодня"
        action={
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
        }
      />
      <div className="toc-market-list">{body}</div>
      <div className="toc-summary-foot">
        <span className="toc-muted">Топ-7 из Избранного</span>
        <CardLink href="/trading/tokens">Все токены</CardLink>
      </div>
    </Card>
  );
}

export function TradingCommandStrip({
  summary,
  bots,
  onBuy,
  onClose,
}: {
  summary: CommandPortfolioSummary;
  bots: CommandBotsSummary | null;
  onBuy?: (() => void) | null;
  onClose?: (() => void) | null;
}) {
  const todayTotal = new Decimal(summary.daily).plus(bots?.daily ?? '0').toFixed(2);
  const activeBots = bots?.activeBots ?? 0;
  const stablesShare = Math.min(100, Math.max(0, summary.stablesShare));
  const positionsShare = Math.min(100, Math.max(0, summary.positionsShare));
  const capitalDiffTone =
    summary.capitalDiff === null
      ? 'text-zinc-500'
      : new Decimal(summary.capitalDiff).lt(0)
        ? 'text-negative'
        : new Decimal(summary.capitalDiff).gt(0)
          ? 'text-positive'
          : 'text-zinc-500';

  return (
    <Card className="toc-command">
      <div className="toc-command-inner">
        <div className="toc-command-capital">
          <div className="toc-command-label">
            <WalletIcon className="h-4 w-4" />
            Капитал
          </div>
          <div className="toc-command-capital-value" data-testid="command-capital">
            {formatUsd(summary.capital)}
          </div>
          <div className="toc-command-meta">
            {summary.capitalDiff !== null ? (
              <span className={cn('toc-chip', capitalDiffTone)}>
                {formatPct(summary.capitalDiff)} к пополнению
              </span>
            ) : null}
            <span>Пополнено {formatUsd(summary.deposits)}</span>
          </div>
        </div>

        <div className="toc-alloc">
          <div className="toc-alloc-bar" aria-hidden="true">
            <span className="toc-alloc-stables" style={{ width: `${stablesShare}%` }} />
            <span className="toc-alloc-positions" style={{ width: `${positionsShare}%` }} />
          </div>
          <div className="toc-alloc-legend">
            <span>
              <i className="toc-alloc-dot toc-alloc-dot--stables" aria-hidden />
              Стейблы {formatUsd(summary.cashUsd)}
            </span>
            <span>
              <i className="toc-alloc-dot toc-alloc-dot--positions" aria-hidden />
              Позиции {formatUsd(summary.currentValue)}
            </span>
          </div>
        </div>

        <div className="toc-kpis">
          <div className="toc-kpi">
            <div className="toc-kpi-label">
              <CalculatorIcon className="h-3.5 w-3.5" />
              PL ручной
            </div>
            <div
              data-testid="command-pl-manual"
              className={cn('toc-kpi-value', commandTone(summary.total))}
            >
              {formatSignedUsd(summary.total)}
            </div>
          </div>
          <div className="toc-kpi">
            <div className="toc-kpi-label">
              <RobotIcon className="h-3.5 w-3.5" />
              PL ботов
            </div>
            <div
              data-testid="command-pl-bots"
              className={cn('toc-kpi-value', bots ? commandTone(bots.total) : '')}
            >
              {bots ? formatSignedUsd(bots.total) : '—'}
            </div>
          </div>
          <div className="toc-kpi">
            <div className="toc-kpi-label">
              <OmIcon name="clock" className="h-3.5 w-3.5" />
              PL за сегодня
            </div>
            <div
              data-testid="command-pl-today"
              className={cn('toc-kpi-value', commandTone(todayTotal))}
            >
              {formatSignedUsd(todayTotal)}
            </div>
          </div>
          <div className="toc-kpi toc-kpi--wide">
            <div className="toc-kpi-label">
              <ListIcon className="h-3.5 w-3.5" />В работе
            </div>
            <div className="toc-kpi-value toc-kpi-value--text" data-testid="command-in-work">
              {summary.activeOrdersCount}{' '}
              {pluralizeRu(summary.activeOrdersCount, 'ордер', 'ордера', 'ордеров')} · {activeBots}{' '}
              {pluralizeRu(activeBots, 'робот', 'робота', 'роботов')}
            </div>
          </div>
        </div>

        <div className="toc-command-actions">
          <Button
            variant="danger"
            className="toc-cmd-btn toc-btn-soft-danger"
            onClick={onClose ?? undefined}
            disabled={!onClose}
          >
            <OmIcon name="arrow-down-left" className="h-4 w-4" />
            Закрыть
          </Button>
          <Button
            variant="primary"
            className="toc-cmd-btn"
            onClick={onBuy ?? undefined}
            disabled={!onBuy}
          >
            <PlusGlyph className="h-4 w-4" />
            Купить
          </Button>
        </div>
      </div>
    </Card>
  );
}
