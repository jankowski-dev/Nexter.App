import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Input } from '@/components/ui/input';
import { OmIcon } from '@/components/ui/om-icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatUsd } from '@/lib/format';
import { useMemo, useState } from 'react';
import type {
  SandboxReplayChartAction,
  SandboxReplayChartActionKind,
  SandboxReplayChartToken,
  SandboxReplayDecision,
  SandboxReplayDecisionAction,
} from '@nexter/contracts';
import { useSandboxReplayChart, useSandboxReplayDecisions } from './sandbox-hooks';
import { sandboxStrategyLabel } from './sandbox-labels';
import { sandboxV2DecisionActionLabels, sandboxV2DecisionActionTones } from './sandbox-v2-helpers';
import { SandboxV2Notice } from './sandbox-v2-ui';

const ACTION_KINDS: SandboxReplayChartActionKind[] = [
  'buy',
  'sell',
  'reject',
  'expire',
  'counterfactual',
];

const ACTION_LABELS: Record<SandboxReplayChartActionKind, string> = {
  buy: 'Покупка',
  sell: 'Продажа',
  reject: 'Отклонено',
  expire: 'Истекло',
  counterfactual: 'Ретроспектива',
};

const ACTION_TONES: Record<
  SandboxReplayChartActionKind,
  'success' | 'info' | 'danger' | 'neutral' | 'warning'
> = {
  buy: 'success',
  sell: 'info',
  reject: 'danger',
  expire: 'neutral',
  counterfactual: 'warning',
};

function formatActionTime(time: number): string {
  return formatDateTime(new Date(time).toISOString());
}

function actionPrice(
  action: SandboxReplayChartAction,
  token: SandboxReplayChartToken | undefined,
): number | null {
  if (action.priceUsd !== null) return Number(action.priceUsd);
  let close: number | null = null;
  for (const candle of token?.candles ?? []) {
    if (candle.time > action.time) break;
    close = Number(candle.closeUsd);
  }
  return close;
}

function ReplayPriceChart({
  token,
  actions,
  selectedActionId,
  onSelect,
}: {
  token: SandboxReplayChartToken;
  actions: readonly SandboxReplayChartAction[];
  selectedActionId: string | null;
  onSelect: (action: SandboxReplayChartAction) => void;
}) {
  if (token.candles.length === 0) {
    return (
      <div className="sandbox-v2-chart-empty">Для этого токена в окне прогона нет свечей.</div>
    );
  }

  const width = 960;
  const height = 320;
  const padding = { top: 20, right: 16, bottom: 40, left: 56 };
  const values = token.candles.map((candle) => Number(candle.closeUsd));
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const span = maxValue - minValue || 1;
  const minTime = token.candles[0]?.time ?? 0;
  const maxTime = token.candles[token.candles.length - 1]?.time ?? minTime + 1;
  const timeSpan = maxTime - minTime || 1;
  const x = (time: number) =>
    padding.left + ((time - minTime) / timeSpan) * (width - padding.left - padding.right);
  const y = (price: number) =>
    height - padding.bottom - ((price - minValue) / span) * (height - padding.top - padding.bottom);
  const path = token.candles
    .map((candle, index) => {
      const px = x(candle.time);
      const py = y(Number(candle.closeUsd));
      return `${index === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`;
    })
    .join(' ');
  const tokenActions = actions.filter((action) => action.tokenId === token.tokenId);

  return (
    <div className="sandbox-v2-chart-scroll">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="sandbox-v2-chart-svg"
        role="img"
        aria-label="График цены и действий прогона"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const lineY = padding.top + (height - padding.top - padding.bottom) * ratio;
          return (
            <line
              key={ratio}
              x1={padding.left}
              x2={width - padding.right}
              y1={lineY}
              y2={lineY}
              stroke="var(--nx-chart-grid)"
              strokeWidth="1"
            />
          );
        })}
        <path
          d={path}
          fill="none"
          stroke="var(--nx-text-2)"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {tokenActions.map((action) => {
          const price = actionPrice(action, token);
          if (price === null) return null;
          const selected = selectedActionId === action.id;
          const cx = x(action.time);
          const cy = y(price);
          return (
            <g
              key={action.id}
              role="button"
              tabIndex={0}
              aria-label={`${ACTION_LABELS[action.kind]}: ${action.reasonText || action.reasonCode} (${action.reasonCode})`}
              onClick={() => onSelect(action)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(action);
                }
              }}
              className={`sandbox-v2-chart-marker is-${action.kind}`}
            >
              {selected ? (
                <circle cx={cx} cy={cy} r="11" fill="none" stroke="currentColor" strokeWidth="2" />
              ) : null}
              <circle
                className="sandbox-v2-chart-marker-ring"
                cx={cx}
                cy={cy}
                r="13"
                fill="none"
                stroke="var(--nx-primary)"
                strokeWidth="2"
              />
              {action.kind === 'counterfactual' ? (
                <rect
                  x={cx - 4.5}
                  y={cy - 4.5}
                  width="9"
                  height="9"
                  fill="var(--nx-surface)"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              ) : action.kind === 'reject' || action.kind === 'expire' ? (
                <path
                  d={`M${cx},${cy - 6.5} L${cx + 6.5},${cy + 4.5} L${cx - 6.5},${cy + 4.5} Z`}
                  fill="currentColor"
                />
              ) : (
                <circle cx={cx} cy={cy} r="4.8" fill="currentColor" />
              )}
            </g>
          );
        })}
        <text x={padding.left} y={height - 10} fontSize="10" fill="var(--nx-text-3)">
          {formatActionTime(minTime)}
        </text>
        <text
          x={width - padding.right}
          y={height - 10}
          textAnchor="end"
          fontSize="10"
          fill="var(--nx-text-3)"
        >
          {formatActionTime(maxTime)}
        </text>
        <text x={padding.left} y={padding.top + 4} fontSize="10" fill="var(--nx-text-3)">
          {maxValue.toFixed(4)}
        </text>
        <text
          x={padding.left}
          y={height - padding.bottom - 5}
          fontSize="10"
          fill="var(--nx-text-3)"
        >
          {minValue.toFixed(4)}
        </text>
      </svg>
    </div>
  );
}

function SelectedAction({ action }: { action: SandboxReplayChartAction | null }) {
  if (!action) {
    return (
      <p className="sandbox-v2-chart-hint">
        Нажмите на точку на графике, чтобы увидеть причину действия.
      </p>
    );
  }
  return (
    <div className="sandbox-v2-selected-action">
      <div className="sandbox-v2-selected-action-head">
        <Badge tone={ACTION_TONES[action.kind]}>{ACTION_LABELS[action.kind]}</Badge>
        <span className="sandbox-v2-mono">{formatActionTime(action.time)}</span>
        <code>{action.reasonCode}</code>
        {action.priceUsd !== null ? (
          <span className="sandbox-v2-selected-action-price">
            Цена: {Number(action.priceUsd).toFixed(6)}
          </span>
        ) : null}
      </div>
      <p className="sandbox-v2-selected-action-text">
        {action.reasonText || 'Причина не указана.'}
      </p>
      <div className="sandbox-v2-selected-action-meta">
        <span>Сумма: {formatUsd(action.amountUsd)}</span>
        {action.pnlUsd !== null ? (
          <span className={Number(action.pnlUsd) >= 0 ? 'is-pos' : 'is-neg'}>
            PL: {formatUsd(action.pnlUsd)}
          </span>
        ) : null}
        {action.intentId ? <span>intent {action.intentId}</span> : null}
        {action.tradeId ? <span>trade {action.tradeId}</span> : null}
      </div>
    </div>
  );
}

function decisionSymbol(tokenId: string, symbolByKey: ReadonlyMap<string, string>): string {
  return symbolByKey.get(tokenId) ?? tokenId;
}

function DecisionsDrawer({
  replayId,
  tokenIds,
  symbolByKey,
  strategyNames,
  onClose,
}: {
  replayId: string;
  tokenIds: readonly string[];
  symbolByKey: ReadonlyMap<string, string>;
  strategyNames?: ReadonlyMap<string, string>;
  onClose: () => void;
}) {
  const decisions = useSandboxReplayDecisions(replayId, null, true);
  const [actionFilter, setActionFilter] = useState<'all' | SandboxReplayDecisionAction>('all');
  const [tokenFilter, setTokenFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [visible, setVisible] = useState(20);

  const rows = useMemo(
    () => decisions.data?.pages.flatMap((page) => page.items) ?? [],
    [decisions.data],
  );
  const total = decisions.data?.pages[0]?.total ?? 0;
  const query = search.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (actionFilter !== 'all' && row.action !== actionFilter) return false;
    if (tokenFilter !== 'all' && row.tokenId !== tokenFilter) return false;
    if (!query) return true;
    const haystack = [
      row.reasonCode,
      row.reasonText,
      row.strategyKey,
      decisionSymbol(row.tokenId, symbolByKey),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const actionCounts = new Map<string, number>();
  for (const row of rows) actionCounts.set(row.action, (actionCounts.get(row.action) ?? 0) + 1);

  function showMore(): void {
    setVisible((current) => current + 20);
    if (visible + 20 >= rows.length && decisions.hasNextPage) {
      void decisions.fetchNextPage();
    }
  }

  const actionOptions: Array<'all' | SandboxReplayDecisionAction> = [
    'all',
    'buy',
    'sell',
    'hold',
    'block',
    'noop',
  ];
  const actionIcons: Record<'all' | SandboxReplayDecisionAction, string> = {
    all: 'list',
    buy: 'arrow-up',
    sell: 'arrow-down',
    hold: 'clock',
    block: 'shield',
    noop: 'activity',
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Все решения прогона"
      description="Полный детерминированный журнал решений: hold, block, risk checks и действия."
      size="lg"
      panelClassName="sandbox-v2-decisions-drawer"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Закрыть
        </Button>
      }
    >
      <div className="sandbox-v2-decisions">
        <div className="sandbox-v2-decisions-toolbar">
          <FilterTabs
            value={actionFilter}
            onChange={(next) => {
              setActionFilter(next);
              setVisible(20);
            }}
            ariaLabel="Фильтр решений по действию"
            options={actionOptions.map((value) => ({
              value,
              label: value === 'all' ? 'Все' : sandboxV2DecisionActionLabels[value],
              count: value === 'all' ? rows.length : (actionCounts.get(value) ?? 0),
              icon: (
                <OmIcon
                  name={actionIcons[value] as Parameters<typeof OmIcon>[0]['name']}
                  className="h-4 w-4"
                />
              ),
              testId: `sandbox-v2-decision-filter-${value}`,
            }))}
          />
        </div>
        <div className="sandbox-v2-decisions-toolbar">
          {tokenIds.length > 1 ? (
            <SegmentedControl
              ariaLabel="Фильтр решений по токену"
              size="sm"
              value={tokenFilter}
              onChange={(next) => {
                setTokenFilter(next);
                setVisible(20);
              }}
              options={[
                { value: 'all', label: 'Все токены' },
                ...tokenIds.map((tokenId) => ({
                  value: tokenId,
                  label: decisionSymbol(tokenId, symbolByKey),
                })),
              ]}
            />
          ) : null}
          <Input
            type="search"
            className="sandbox-v2-search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisible(20);
            }}
            placeholder="Поиск по причине или токену"
            aria-label="Поиск решений"
          />
        </div>

        {decisions.isPending ? <LoadingRows rows={5} /> : null}
        {decisions.isError ? (
          <ErrorState
            message={toRussianError(decisions.error, 'Не удалось восстановить журнал решений')}
            onRetry={() => void decisions.refetch()}
          />
        ) : null}
        {!decisions.isPending && !decisions.isError ? (
          <>
            <p className="sandbox-v2-help">
              Записей: {total} · показано {Math.min(visible, filtered.length)}
              {filtered.length < rows.length ? ` из ${filtered.length} (фильтр)` : ''}
            </p>
            {filtered.length === 0 ? (
              <div className="sandbox-v2-empty-inline">
                <p className="sandbox-v2-help">Решений не найдено.</p>
              </div>
            ) : (
              <div className="sandbox-v2-decision-list">
                {filtered.slice(0, visible).map((row, index) => (
                  <DecisionRow
                    key={`${row.time}-${row.tokenId}-${row.reasonCode}-${index}`}
                    row={row}
                    symbolByKey={symbolByKey}
                    strategyNames={strategyNames}
                  />
                ))}
              </div>
            )}
            {filtered.length > visible || decisions.hasNextPage ? (
              <div className="sandbox-v2-show-more">
                <Button
                  variant="secondary"
                  onClick={showMore}
                  disabled={decisions.isFetchingNextPage}
                >
                  {decisions.isFetchingNextPage ? 'Загружаю…' : 'Ещё'}
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Drawer>
  );
}

function DecisionRow({
  row,
  symbolByKey,
  strategyNames,
}: {
  row: SandboxReplayDecision;
  symbolByKey: ReadonlyMap<string, string>;
  strategyNames?: ReadonlyMap<string, string>;
}) {
  return (
    <div className="sandbox-v2-decision-row">
      <span className="sandbox-v2-decision-time">{formatActionTime(row.time)}</span>
      <Badge tone={sandboxV2DecisionActionTones[row.action]}>
        {sandboxV2DecisionActionLabels[row.action]}
      </Badge>
      <span className="sandbox-v2-decision-token">{decisionSymbol(row.tokenId, symbolByKey)}</span>
      <span className="sandbox-v2-decision-strategy">
        {row.strategyKey
          ? (strategyNames?.get(row.strategyKey) ?? sandboxStrategyLabel(row.strategyKey))
          : '—'}
      </span>
      <span className="sandbox-v2-decision-reason">
        <code>{row.reasonCode}</code>
        {row.reasonText ? <span> · {row.reasonText}</span> : null}
      </span>
      {row.sizeUsd !== null ? (
        <span className="sandbox-v2-decision-size">{formatUsd(row.sizeUsd)}</span>
      ) : null}
    </div>
  );
}

export function SandboxV2ActionChart({
  replayId,
  symbolByKey,
  strategyNames,
}: {
  replayId: string;
  symbolByKey: ReadonlyMap<string, string>;
  strategyNames?: ReadonlyMap<string, string>;
}) {
  const chart = useSandboxReplayChart(replayId, true);
  const [tokenId, setTokenId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decisionsOpen, setDecisionsOpen] = useState(false);

  const data = chart.data;
  const selectedTokenId =
    tokenId ??
    data?.tokens.find((token) => token.candles.length > 0)?.tokenId ??
    data?.tokens[0]?.tokenId ??
    null;
  const token = data?.tokens.find((item) => item.tokenId === selectedTokenId);
  const actions = data?.actions ?? [];
  const selected = actions.find((action) => action.id === selectedId) ?? null;
  const tokenIds = data?.tokens.map((item) => item.tokenId) ?? [];
  const tokenLabel = (id: string): string => symbolByKey.get(id) ?? id;

  return (
    <Card className="sandbox-v2-panel sandbox-v2-chart-card">
      <div className="sandbox-v2-card-head-row">
        <div>
          <h3 className="sandbox-v2-card-title">Карта действий</h3>
          <p className="sandbox-v2-card-sub">
            Цена токена, входы/выходы и причины решений. Нажмите на маркер для деталей.
          </p>
        </div>
        <div className="sandbox-v2-chart-tools">
          {data && data.tokens.length > 1 ? (
            <SegmentedControl
              ariaLabel="Токен графика"
              size="sm"
              value={selectedTokenId ?? ''}
              onChange={(next) => {
                setTokenId(next);
                setSelectedId(null);
              }}
              options={data.tokens.map((item) => ({
                value: item.tokenId,
                label: tokenLabel(item.tokenId),
              }))}
            />
          ) : null}
          <Button variant="secondary" onClick={() => setDecisionsOpen(true)}>
            Все решения
          </Button>
        </div>
      </div>

      {chart.isPending ? <LoadingRows rows={3} /> : null}
      {chart.isError ? (
        <ErrorState
          message={toRussianError(chart.error, 'Не удалось загрузить карту действий')}
          onRetry={() => void chart.refetch()}
        />
      ) : null}

      {data && token ? (
        <div className="sandbox-v2-chart-body">
          <div className="sandbox-v2-chart-legend">
            {ACTION_KINDS.map((kind) => (
              <span key={kind} className={`sandbox-v2-legend-dot is-${kind}`}>
                <i />
                {ACTION_LABELS[kind]}
              </span>
            ))}
          </div>
          <ReplayPriceChart
            token={token}
            actions={actions}
            selectedActionId={selectedId}
            onSelect={(action) => setSelectedId(action.id)}
          />
          <SelectedAction action={selected} />
          <p className="sandbox-v2-help">{data.note}</p>
        </div>
      ) : null}

      {data && !token && data.tokens.length === 0 ? (
        <SandboxV2Notice tone="neutral">В окне прогона нет свечей для графика.</SandboxV2Notice>
      ) : null}

      {decisionsOpen ? (
        <DecisionsDrawer
          replayId={replayId}
          tokenIds={tokenIds}
          symbolByKey={symbolByKey}
          strategyNames={strategyNames}
          onClose={() => setDecisionsOpen(false)}
        />
      ) : null}
    </Card>
  );
}
