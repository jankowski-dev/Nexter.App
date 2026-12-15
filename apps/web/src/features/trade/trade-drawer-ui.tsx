import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import { TokenIcon } from '@/components/token-icon';
import { OmIcon } from '@/components/ui/om-icons';
import { StatusNotice } from '@/components/ui/status-notice';
import { Switch } from '@/components/ui/switch';
import { formatPct, formatUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Asset } from '@nexter/contracts';
import type { CSSProperties, ReactNode } from 'react';
import { clampDelayedShift } from './trade-fields';

export function TradeDrawerHeaderInfo({
  token,
  chainCode,
  chainName,
  actionLabel,
}: {
  token: Asset;
  chainCode: 'bsc' | 'ethereum' | null;
  chainName: string | null;
  actionLabel: string;
}) {
  return (
    <div data-testid="trade-header" className="om-header-info">
      <span className="om-asset-avatar">
        <TokenIcon
          logoUrl={token.logoUrl}
          symbol={token.symbol}
          className="om-token om-token-lg text-xs"
        />
        {chainCode ? (
          <span data-testid="trade-header-network-badge" className="om-net-badge">
            {chainCode === 'bsc' ? <BnbIcon /> : <EthIcon />}
          </span>
        ) : null}
      </span>
      <div className="om-header-text">
        <h2 className="om-modal-title">{actionLabel}</h2>
        <div className="om-modal-sub">
          <b>{token.symbol}</b> · {token.name} · {chainName ?? token.chainCode.toUpperCase()}
        </div>
      </div>
    </div>
  );
}

export function TradeModeToggle({
  channel,
  onToggle,
  disabled = false,
}: {
  channel: 'onchain' | 'manual';
  onToggle: () => void;
  disabled?: boolean;
}) {
  const label =
    channel === 'onchain' ? 'Переключить на ручной режим' : 'Переключить на ончейн режим';
  return (
    <button
      type="button"
      data-testid="trade-mode-toggle"
      onClick={onToggle}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn('om-icon-btn', channel === 'manual' && 'is-active')}
    >
      <OmIcon name={channel === 'onchain' ? 'pencil' : 'link'} />
    </button>
  );
}

export function BorderlessAmountField({
  icon,
  onIconClick,
  iconLabel,
  iconDisabled = false,
  value,
  onValueChange,
  onFocus,
  onBlur,
  placeholder = '999',
  disabled = false,
  ariaLabel,
  right,
  testId = 'trade-amount-input',
  autoFocus = false,
  inputClassName,
  highlight = false,
}: {
  icon?: ReactNode;
  onIconClick?: () => void;
  iconLabel?: string;
  iconDisabled?: boolean;
  value: string;
  onValueChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel: string;
  right?: ReactNode;
  testId?: string;
  autoFocus?: boolean;
  inputClassName?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        'om-amount-field flex min-w-0 flex-1 items-center gap-2.5',
        highlight && 'om-amount-field--highlight bg-sky-50/70 px-2 text-sky-700',
      )}
    >
      {icon ? (
        onIconClick ? (
          <button
            type="button"
            aria-label={iconLabel}
            title={iconLabel}
            onClick={onIconClick}
            disabled={iconDisabled || disabled}
            className="om-field-icon-btn"
          >
            {icon}
          </button>
        ) : (
          <span className="om-field-icon">{icon}</span>
        )
      ) : null}
      <input
        data-testid={testId}
        aria-label={ariaLabel}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={placeholder}
        disabled={disabled}
        autoFocus={autoFocus}
        className={cn(
          'om-amount-input border-0 text-[40px] font-semibold',
          highlight && 'text-sky-700 placeholder:text-sky-300',
          inputClassName,
        )}
      />
      {right ? <div className="om-field-right">{right}</div> : null}
    </div>
  );
}

function DetailStrip({
  minimum,
  gasUsd,
  priceImpactBps,
  slippageBps,
  slippageOptions,
  onSlippageChange,
  slippageDisabled = false,
}: {
  minimum: string | null;
  gasUsd: string | null | undefined;
  priceImpactBps: number | null | undefined;
  slippageBps: number;
  slippageOptions: number[];
  onSlippageChange: (value: number) => void;
  slippageDisabled?: boolean;
}) {
  return (
    <div className="om-details">
      <div className="om-detail-cell">
        <span className="om-detail-lbl">
          <OmIcon name="shield-check" />
          Минимум
        </span>
        <span className="om-detail-val">{minimum ?? '—'}</span>
      </div>
      <div className="om-detail-cell">
        <span className="om-detail-lbl">
          <OmIcon name="fuel" />
          Газ
        </span>
        <span className="om-detail-val">{gasUsd ? formatUsd(gasUsd) : '—'}</span>
      </div>
      <div className="om-detail-cell">
        <span className="om-detail-lbl">
          <OmIcon name="activity" />
          <span className="om-sr-only">Price impact</span>
          <span aria-hidden="true">Влияние</span>
        </span>
        <span className="om-detail-val">
          {priceImpactBps == null ? '—' : formatPct((priceImpactBps / 100).toFixed(2))}
        </span>
      </div>
      <div className="om-detail-cell">
        <span className="om-detail-lbl">
          <OmIcon name="sliders" />
          <span className="om-sr-only">Проскальзывание</span>
          <span aria-hidden="true">Слиппедж</span>
        </span>
        <span className="om-detail-val om-detail-select-wrap">
          <select
            aria-label="Проскальзывание"
            className="om-detail-select"
            value={slippageBps}
            onChange={(event) => onSlippageChange(Number(event.target.value))}
            disabled={slippageDisabled}
          >
            {slippageOptions.map((value) => (
              <option key={value} value={value}>
                {(value / 100).toFixed(2)}%
              </option>
            ))}
          </select>
        </span>
      </div>
    </div>
  );
}

export function TradeReceiveCard({
  receiveLabel,
  receiveValue,
  difference,
  minimum,
  gasUsd,
  priceImpactBps,
  slippageBps,
  slippageOptions,
  onSlippageChange,
  slippageDisabled = false,
  extra,
  receiveRight,
  previewError,
  previewFetching = false,
  onRetryPreview,
}: {
  receiveLabel: string;
  receiveValue: string;
  difference: number | null;
  minimum: string | null;
  gasUsd: string | null | undefined;
  priceImpactBps: number | null | undefined;
  slippageBps: number;
  slippageOptions: number[];
  onSlippageChange: (value: number) => void;
  slippageDisabled?: boolean;
  extra?: ReactNode;
  receiveRight?: ReactNode;
  previewError?: string | null;
  previewFetching?: boolean;
  onRetryPreview?: () => void;
}) {
  return (
    <div data-testid="trade-receive-card" className="om-amount-card om-receive-card">
      <div className="om-card-top">
        <span className="om-card-label">{receiveLabel}</span>
        <span
          className={cn(
            'om-diff',
            difference === null
              ? 'is-muted'
              : difference > 0
                ? 'is-positive'
                : difference < 0
                  ? 'is-negative'
                  : 'is-muted',
          )}
          title="Разница к рынку"
        >
          {difference === null ? '—' : formatPct(difference.toFixed(2))}
        </span>
      </div>
      <div className="om-receive-row">
        <div className="om-receive-value">{receiveValue}</div>
        {receiveRight ? <div className="om-receive-right">{receiveRight}</div> : null}
      </div>
      <div className="om-receive-details">
        <DetailStrip
          minimum={minimum}
          gasUsd={gasUsd}
          priceImpactBps={priceImpactBps}
          slippageBps={slippageBps}
          slippageOptions={slippageOptions}
          onSlippageChange={onSlippageChange}
          slippageDisabled={slippageDisabled}
        />
      </div>
      {extra ? <div className="om-receive-extra">{extra}</div> : null}
      {previewError ? (
        <StatusNotice
          tone="warning"
          action={
            onRetryPreview ? (
              <button type="button" onClick={onRetryPreview} disabled={previewFetching}>
                {previewFetching ? '…' : 'Обновить'}
              </button>
            ) : undefined
          }
        >
          {previewError}
        </StatusNotice>
      ) : null}
    </div>
  );
}

export function TradeCollapsibleBlock({
  id,
  title,
  summary,
  checked,
  onCheckedChange,
  disabled = false,
  children,
  testId,
}: {
  id: string;
  title: string;
  summary?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId ?? `trade-block-${id}`}
      className={cn('om-panel om-collapsible', disabled && 'is-disabled')}
    >
      <div className="om-collapsible-head">
        <div className="om-collapsible-text">
          <div className="om-collapsible-title">{title}</div>
          {summary ? <div className="om-collapsible-summary">{summary}</div> : null}
        </div>
        <Switch
          label={`Включить ${title}`}
          checked={checked}
          onChange={onCheckedChange}
          disabled={disabled}
        />
      </div>
      {checked ? (
        <div id={id} className="om-collapsible-body">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function TradeProtectionBlock({
  tone,
  title,
  checked,
  onCheckedChange,
  value,
  onValueChange,
  onBlur,
  hint,
  error,
  chips,
  disabled = false,
  testId,
}: {
  tone: 'sky' | 'rose';
  title: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  value: string;
  onValueChange: (value: string) => void;
  onBlur?: () => void;
  hint?: string;
  error?: string | null;
  chips: number[];
  disabled?: boolean;
  testId?: string;
}) {
  const sign = tone === 'sky' ? '+' : '−';
  const summary = checked ? (value.trim() ? `${sign}${value.trim()}%` : 'Включено') : 'Выключено';
  return (
    <TradeCollapsibleBlock
      id={`trade-protection-${tone}`}
      title={title}
      summary={
        <span className={checked ? (tone === 'sky' ? 'is-tp' : 'is-sl') : undefined}>
          {summary}
        </span>
      }
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      testId={testId ?? `trade-block-${tone}`}
    >
      <div
        className={cn('om-mini-field', tone === 'sky' ? 'om-mini-field--tp' : 'om-mini-field--sl')}
      >
        <div className="om-mini-label">
          <OmIcon name={tone === 'sky' ? 'target' : 'shield'} />
          {title}
        </div>
        <BorderlessAmountField
          value={value}
          onValueChange={onValueChange}
          onBlur={onBlur}
          placeholder={tone === 'sky' ? '10' : '5'}
          disabled={disabled}
          ariaLabel={title}
          testId={`trade-protection-${tone}-input`}
          inputClassName="om-amount-input--compact"
          right={<span className="om-mini-suffix">%</span>}
        />
        <div className="om-mini-chips">
          {chips.map((pct) => (
            <button
              key={pct}
              type="button"
              className={cn('om-chip-btn', tone === 'sky' ? 'is-tp' : 'is-sl')}
              onClick={() => onValueChange(String(pct))}
              disabled={disabled}
            >
              {sign}
              {pct}%
            </button>
          ))}
        </div>
        {hint ? <div className="om-mini-hint">{hint}</div> : null}
        {error ? <div className="om-mini-error">{error}</div> : null}
      </div>
    </TradeCollapsibleBlock>
  );
}

export function TradeAutomationBlock({
  takeProfitPct,
  stopLossPct,
  onTakeProfitChange,
  onStopLossChange,
  takeProfitHint,
  stopLossHint,
  takeProfitError,
  stopLossError,
  disabled = false,
}: {
  takeProfitPct: string;
  stopLossPct: string;
  onTakeProfitChange: (value: string) => void;
  onStopLossChange: (value: string) => void;
  takeProfitHint?: string;
  stopLossHint?: string;
  takeProfitError?: string | null;
  stopLossError?: string | null;
  disabled?: boolean;
}) {
  const field = (
    tone: 'tp' | 'sl',
    title: string,
    value: string,
    onChange: (value: string) => void,
    hint: string | undefined,
    error: string | null | undefined,
    testId: string,
  ) => {
    const tp = tone === 'tp';
    const sign = tp ? '+' : '−';
    return (
      <div className={cn('om-mini-field', tp ? 'om-mini-field--tp' : 'om-mini-field--sl')}>
        <div className="om-mini-label">
          <OmIcon name={tp ? 'target' : 'shield'} />
          {title}
        </div>
        <div className="om-mini-input-row">
          <input
            className="om-mini-input border-0"
            type="number"
            min={0}
            placeholder="не задан"
            aria-label={title}
            data-testid={testId}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
          />
          <span>%</span>
        </div>
        <div className="om-mini-chips">
          {[5, 10, 20, 50].map((pct) => (
            <button
              key={pct}
              type="button"
              className={cn('om-chip-btn', tp ? 'is-tp' : 'is-sl')}
              onClick={() => onChange(String(pct))}
              disabled={disabled}
            >
              {sign}
              {pct}%
            </button>
          ))}
        </div>
        {hint ? <div className="om-mini-hint">{hint}</div> : null}
        {error ? <div className="om-mini-error">{error}</div> : null}
      </div>
    );
  };

  return (
    <div data-testid="trade-automation-block" className="om-panel om-automation-panel">
      <div className="om-panel-title">
        <OmIcon name="target" />
        Автоматика · тейк-профит и стоп-лосс
      </div>
      <div className="om-split-2">
        {field(
          'tp',
          'Тейк-профит',
          takeProfitPct,
          onTakeProfitChange,
          takeProfitHint,
          takeProfitError,
          'trade-take-profit-input',
        )}
        {field(
          'sl',
          'Стоп-лосс',
          stopLossPct,
          onStopLossChange,
          stopLossHint,
          stopLossError,
          'trade-stop-loss-input',
        )}
      </div>
    </div>
  );
}

export function TradeShiftControls({
  shiftPct,
  onChange,
  disabled = false,
}: {
  shiftPct: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const shift = clampDelayedShift(shiftPct);
  const label = shift === 0 ? '0%' : `−${shift}%`;
  const fill = `${(shift / 90) * 100}%`;
  return (
    <div data-testid="trade-shift-controls" className="om-panel om-shift-panel">
      <div className="om-shift-head">
        <div className="om-panel-title">
          <OmIcon name="clock" />
          Покупка ниже рынка
        </div>
        <span className="om-shift-value">{label}</span>
      </div>
      <input
        type="range"
        className="om-range"
        style={{ '--om-fill': fill } as CSSProperties}
        min={0}
        max={90}
        step={1}
        value={shift}
        aria-label="Сдвиг цены, %"
        onChange={(event) => onChange(clampDelayedShift(Number(event.target.value)))}
        disabled={disabled}
      />
      <div className="om-range-marks">
        {[0, 5, 10, 20, 50].map((pct) => (
          <button
            key={pct}
            type="button"
            onClick={() => onChange(clampDelayedShift(pct))}
            disabled={disabled}
          >
            {pct}%
          </button>
        ))}
      </div>
      <div className="om-shift-meta">
        <span>Сдвиг цены</span>
        <div className="om-stepper">
          <button
            type="button"
            aria-label="Уменьшить сдвиг на 1%"
            onClick={() => onChange(clampDelayedShift(shift - 1))}
            disabled={disabled || shift <= 0}
          >
            −
          </button>
          <span>{label}</span>
          <button
            type="button"
            aria-label="Увеличить сдвиг на 1%"
            onClick={() => onChange(clampDelayedShift(shift + 1))}
            disabled={disabled || shift >= 90}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

export function TradeDataPanel({
  outputLabel,
  outputValue,
  difference,
  metrics,
  subblockTitle,
  subblockRows,
  subblockExtra,
  receiveRight,
  receiveInput,
  previewError,
  previewFetching = false,
  onRetryPreview,
  delayed = false,
}: {
  outputLabel: string;
  outputValue: string;
  difference: number | null;
  metrics?: {
    minimum: string | null;
    gasUsd: string | null | undefined;
    priceImpactBps: number | null | undefined;
    slippageBps: number;
    slippageOptions: number[];
    onSlippageChange: (value: number) => void;
    slippageDisabled?: boolean;
  } | null;
  subblockTitle: string;
  subblockRows: Array<{
    label: string;
    value: string;
    tone?: 'positive' | 'negative' | 'default';
  }>;
  subblockExtra?: ReactNode;
  receiveRight?: ReactNode;
  receiveInput?: ReactNode;
  previewError?: string | null;
  previewFetching?: boolean;
  onRetryPreview?: () => void;
  delayed?: boolean;
}) {
  return (
    <div
      data-testid="trade-data-panel"
      className={cn('om-data-panel', delayed && 'om-data-panel--delayed')}
    >
      <div className="om-amount-card om-receive-card">
        <div className="om-card-top">
          <span className="om-card-label">{outputLabel}</span>
          <span
            className={cn(
              'om-diff',
              difference === null
                ? 'is-muted'
                : difference > 0
                  ? 'is-positive'
                  : difference < 0
                    ? 'is-negative'
                    : 'is-muted',
            )}
            title="Разница к рынку"
          >
            {difference === null ? '—' : formatPct(difference.toFixed(2))}
          </span>
        </div>
        <div className="om-receive-row">
          {receiveInput ?? <div className="om-receive-value">{outputValue}</div>}
          {receiveRight ? <div className="om-receive-right">{receiveRight}</div> : null}
        </div>
        {metrics ? (
          <div className="om-receive-details">
            <DetailStrip
              minimum={metrics.minimum}
              gasUsd={metrics.gasUsd}
              priceImpactBps={metrics.priceImpactBps}
              slippageBps={metrics.slippageBps}
              slippageOptions={metrics.slippageOptions}
              onSlippageChange={metrics.onSlippageChange}
              slippageDisabled={metrics.slippageDisabled}
            />
          </div>
        ) : null}
      </div>

      <div className="om-summary-block">
        <div className="om-summary-title">{subblockTitle}</div>
        <div className="om-summary-grid">
          {subblockRows.map((row) => (
            <div key={row.label} className="om-summary-cell">
              <span className="om-summary-label">{row.label}</span>
              <span
                className={cn(
                  'om-summary-value',
                  row.tone === 'positive'
                    ? 'is-positive'
                    : row.tone === 'negative'
                      ? 'is-negative'
                      : undefined,
                )}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
        {subblockExtra ? <div className="om-summary-extra">{subblockExtra}</div> : null}
      </div>

      <div className="om-preview-note" aria-live="polite">
        {previewFetching ? (
          <>
            <span className="om-spinner om-spinner--tone" aria-hidden="true" />
            <span>Обновляем котировку…</span>
          </>
        ) : (
          <>
            <OmIcon name="bolt" />
            <span>Котировка обновится автоматически · KyberSwap</span>
          </>
        )}
      </div>

      {previewError ? (
        <StatusNotice
          tone="warning"
          action={
            onRetryPreview ? (
              <button type="button" onClick={onRetryPreview} disabled={previewFetching}>
                {previewFetching ? '…' : 'Обновить'}
              </button>
            ) : undefined
          }
        >
          {previewError}
        </StatusNotice>
      ) : null}
    </div>
  );
}
