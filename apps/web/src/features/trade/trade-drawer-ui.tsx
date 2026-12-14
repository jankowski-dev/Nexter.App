import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import { TokenIcon } from '@/components/token-icon';
import { PencilIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { formatPct, formatUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Asset } from '@nexter/contracts';
import { clampDelayedShift } from './trade-fields';
import type { ReactNode } from 'react';

function OnchainIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 13a5 5 0 0 0 7.07 0l2-2a5 5 0 0 0-7.07-7.07l-1.2 1.2" />
      <path d="M14 11a5 5 0 0 0-7.07 0l-2 2a5 5 0 0 0 7.07 7.07l1.2-1.2" />
    </svg>
  );
}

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
    <div data-testid="trade-header" className="flex min-w-0 items-center gap-2.5">
      <span className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center">
        <TokenIcon logoUrl={token.logoUrl} symbol={token.symbol} className="h-9 w-9 text-xs" />
        {chainCode ? (
          <span
            data-testid="trade-header-network-badge"
            className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center overflow-hidden rounded-full border border-white bg-white shadow-sm"
          >
            <span className="flex scale-75 items-center justify-center">
              {chainCode === 'bsc' ? <BnbIcon /> : <EthIcon />}
            </span>
          </span>
        ) : null}
      </span>
      <div className="flex min-w-0 flex-col leading-tight">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-sm font-semibold text-zinc-900">{token.symbol}</span>
          <span className="truncate text-xs text-zinc-500">{token.name}</span>
        </div>
        <span className="truncate text-[11px] text-zinc-500">
          {chainName ?? token.chainCode.toUpperCase()}
        </span>
      </div>
      <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-zinc-200" />
      <h2 className="min-w-0 truncate text-sm font-semibold text-zinc-900">{actionLabel}</h2>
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
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {channel === 'onchain' ? <PencilIcon className="h-4 w-4" /> : <OnchainIcon />}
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
  icon: ReactNode;
  onIconClick?: () => void;
  iconLabel?: string;
  iconDisabled?: boolean;
  value: string;
  onValueChange: (value: string) => void;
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
        'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl transition-colors',
        highlight && 'bg-sky-50/70 px-2 text-sky-700',
      )}
    >
      {onIconClick ? (
        <button
          type="button"
          aria-label={iconLabel}
          title={iconLabel}
          onClick={onIconClick}
          disabled={iconDisabled || disabled}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {icon}
        </button>
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center">{icon}</span>
      )}
      <input
        data-testid={testId}
        aria-label={ariaLabel}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        disabled={disabled}
        autoFocus={autoFocus}
        className={cn(
          'min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[40px] font-semibold leading-none tracking-tight text-zinc-900 outline-none placeholder:text-zinc-300 disabled:cursor-not-allowed disabled:opacity-50',
          highlight && 'text-sky-700 placeholder:text-sky-300',
          inputClassName,
        )}
      />
      {right ? <div className="shrink-0">{right}</div> : null}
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
  previewError?: string | null;
  previewFetching?: boolean;
  onRetryPreview?: () => void;
}) {
  return (
    <div
      data-testid="trade-receive-card"
      className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 via-white to-sky-50/60 p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">
          {receiveLabel}
        </div>
        <div
          className={cn(
            'font-mono text-xs font-semibold',
            difference === null
              ? 'text-zinc-400'
              : difference > 0
                ? 'text-positive'
                : difference < 0
                  ? 'text-negative'
                  : 'text-zinc-500',
          )}
          title="Разница к рынку"
        >
          {difference === null ? '—' : formatPct(difference.toFixed(2))}
        </div>
      </div>
      <div className="mt-1 font-mono text-3xl font-semibold tracking-tight text-emerald-950">
        {receiveValue}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-emerald-100/80 bg-white/75 p-2.5 text-xs sm:grid-cols-4">
        <div>
          <div className="text-[10px] text-zinc-500">Минимум</div>
          <div className="mt-0.5 break-words font-mono text-zinc-800">{minimum ?? '—'}</div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500">Газ</div>
          <div className="mt-0.5 font-mono text-zinc-800">{gasUsd ? formatUsd(gasUsd) : '—'}</div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500">Price impact</div>
          <div className="mt-0.5 font-mono text-zinc-800">
            {priceImpactBps == null ? '—' : formatPct((priceImpactBps / 100).toFixed(2))}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500">Проскальзывание</div>
          <select
            aria-label="Проскальзывание"
            className="mt-0.5 w-full bg-transparent font-mono text-xs text-zinc-800 outline-none disabled:opacity-50"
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
        </div>
      </div>

      {extra ? <div className="mt-3 text-xs text-zinc-600">{extra}</div> : null}

      {previewError ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
          <span className="min-w-0">{previewError}</span>
          {onRetryPreview ? (
            <button
              type="button"
              onClick={onRetryPreview}
              disabled={previewFetching}
              className="shrink-0 font-medium underline-offset-2 hover:underline disabled:opacity-50"
            >
              {previewFetching ? '…' : 'Обновить'}
            </button>
          ) : null}
        </div>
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
      className={cn(
        'overflow-hidden rounded-xl border border-zinc-200 bg-white',
        disabled && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-3 px-3.5 py-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-zinc-800">{title}</div>
          {summary ? <div className="mt-0.5 text-[11px] text-zinc-500">{summary}</div> : null}
        </div>
        <Switch
          label={`Включить ${title}`}
          checked={checked}
          onChange={onCheckedChange}
          disabled={disabled}
        />
      </div>
      {checked ? (
        <div id={id} className="border-t border-zinc-100 px-3.5 py-3">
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
  const chipClass =
    tone === 'sky'
      ? 'border-emerald-200 text-emerald-800 hover:bg-emerald-50'
      : 'border-red-200 text-red-800 hover:bg-red-50';
  const hintClass = tone === 'sky' ? 'text-emerald-700' : 'text-red-700';
  const iconClass = tone === 'sky' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700';

  return (
    <TradeCollapsibleBlock
      id={`trade-protection-${tone}`}
      title={title}
      summary={<span className={checked ? hintClass : undefined}>{summary}</span>}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      testId={testId ?? `trade-block-${tone}`}
    >
      <BorderlessAmountField
        icon={
          <span
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-semibold',
              iconClass,
            )}
          >
            {tone === 'sky' ? 'TP' : 'SL'}
          </span>
        }
        value={value}
        onValueChange={onValueChange}
        onBlur={onBlur}
        placeholder={tone === 'sky' ? '10' : '5'}
        disabled={disabled}
        ariaLabel={title}
        testId={`trade-protection-${tone}-input`}
        inputClassName="text-3xl"
        right={<span className="text-2xl font-semibold text-zinc-400">%</span>}
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.map((pct) => (
          <button
            key={pct}
            type="button"
            className={cn(
              'rounded-full border bg-white px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50',
              chipClass,
            )}
            onClick={() => onValueChange(String(pct))}
            disabled={disabled}
          >
            {sign}
            {pct}%
          </button>
        ))}
      </div>
      {hint ? <div className={cn('mt-1.5 text-[11px]', hintClass)}>{hint}</div> : null}
      {error ? <div className="mt-1.5 text-[11px] text-red-700">{error}</div> : null}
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
    tone: 'sky' | 'rose',
    title: string,
    value: string,
    onChange: (value: string) => void,
    hint: string | undefined,
    error: string | null | undefined,
    testId: string,
  ) => {
    const sky = tone === 'sky';
    const sign = sky ? '+' : '−';
    return (
      <div
        className={cn(
          'rounded-xl border p-2.5',
          sky ? 'border-sky-200 bg-sky-50/70' : 'border-red-200 bg-red-50/70',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div
            className={cn(
              'text-[11px] font-semibold uppercase tracking-wide',
              sky ? 'text-sky-800' : 'text-red-800',
            )}
          >
            {title}
          </div>
          <span className={cn('text-[10px]', sky ? 'text-sky-800/70' : 'text-red-800/70')}>%</span>
        </div>
        <Input
          className="mt-1 h-8 text-xs"
          type="number"
          min={0}
          placeholder="не задан"
          aria-label={title}
          data-testid={testId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
        <div className="mt-1.5 flex flex-wrap gap-1">
          {[5, 10, 20, 50].map((pct) => (
            <button
              key={pct}
              type="button"
              className={cn(
                'rounded-md border bg-white/60 px-1.5 py-0.5 text-[10px] font-medium disabled:opacity-50',
                sky
                  ? 'border-sky-200 text-sky-800 hover:bg-sky-100'
                  : 'border-red-200 text-red-800 hover:bg-red-100',
              )}
              onClick={() => onChange(String(pct))}
              disabled={disabled}
            >
              {sign}
              {pct}%
            </button>
          ))}
        </div>
        {hint ? (
          <div className={cn('mt-1 text-[10px]', sky ? 'text-sky-800/70' : 'text-red-800/70')}>
            {hint}
          </div>
        ) : null}
        {error ? <div className="mt-1 text-[10px] text-red-700">{error}</div> : null}
      </div>
    );
  };

  return (
    <div
      data-testid="trade-automation-block"
      className="grid gap-2 rounded-xl border border-zinc-200 bg-white p-2.5 sm:grid-cols-2"
    >
      {field(
        'sky',
        'Тейк-профит',
        takeProfitPct,
        onTakeProfitChange,
        takeProfitHint,
        takeProfitError,
        'trade-take-profit-input',
      )}
      {field(
        'rose',
        'Стоп-лосс',
        stopLossPct,
        onStopLossChange,
        stopLossHint,
        stopLossError,
        'trade-stop-loss-input',
      )}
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
  return (
    <div
      data-testid="trade-shift-controls"
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex flex-wrap gap-1.5">
        {[5, 10, 20, 50].map((pct) => (
          <button
            key={pct}
            type="button"
            className={cn(
              'rounded-full border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50',
              shift === pct
                ? 'border-sky-300 bg-sky-50 text-sky-700'
                : 'border-zinc-200 bg-white text-zinc-600 hover:border-sky-300 hover:text-sky-700',
            )}
            onClick={() => onChange(clampDelayedShift(pct))}
            disabled={disabled}
          >
            {pct}%
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Уменьшить сдвиг на 1%"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 text-sm text-zinc-600 transition hover:border-sky-300 hover:text-sky-700 disabled:opacity-40"
          onClick={() => onChange(clampDelayedShift(shift - 1))}
          disabled={disabled || shift <= 0}
        >
          −
        </button>
        <span className="min-w-12 text-center font-mono text-sm font-semibold text-sky-700">
          {label}
        </span>
        <button
          type="button"
          aria-label="Увеличить сдвиг на 1%"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200 text-sm text-zinc-600 transition hover:border-sky-300 hover:text-sky-700 disabled:opacity-40"
          onClick={() => onChange(clampDelayedShift(shift + 1))}
          disabled={disabled || shift >= 90}
        >
          +
        </button>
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
  previewError?: string | null;
  previewFetching?: boolean;
  onRetryPreview?: () => void;
  delayed?: boolean;
}) {
  return (
    <div
      data-testid="trade-data-panel"
      className={cn(
        'rounded-2xl border p-4',
        delayed
          ? 'border-sky-200/80 bg-gradient-to-br from-sky-50/80 via-white to-emerald-50/50'
          : 'border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 via-white to-sky-50/60',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={cn(
            'text-xs font-medium uppercase tracking-wide',
            delayed ? 'text-sky-700' : 'text-emerald-700',
          )}
        >
          {outputLabel}
        </div>
        <div
          className={cn(
            'font-mono text-xs font-semibold',
            difference === null
              ? 'text-zinc-400'
              : difference > 0
                ? 'text-positive'
                : difference < 0
                  ? 'text-negative'
                  : 'text-zinc-500',
          )}
          title="Разница к рынку"
        >
          {difference === null ? '—' : formatPct(difference.toFixed(2))}
        </div>
      </div>
      <div
        className={cn(
          'mt-1 font-mono text-3xl font-semibold tracking-tight',
          delayed ? 'text-sky-800' : 'text-emerald-950',
        )}
      >
        {outputValue}
      </div>

      {metrics ? (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-emerald-100/80 bg-white/75 p-2.5 text-xs sm:grid-cols-4">
          <div>
            <div className="text-[10px] text-zinc-500">Минимум</div>
            <div className="mt-0.5 break-words font-mono text-zinc-800">
              {metrics.minimum ?? '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500">Газ</div>
            <div className="mt-0.5 font-mono text-zinc-800">
              {metrics.gasUsd ? formatUsd(metrics.gasUsd) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500">Price impact</div>
            <div className="mt-0.5 font-mono text-zinc-800">
              {metrics.priceImpactBps == null
                ? '—'
                : formatPct((metrics.priceImpactBps / 100).toFixed(2))}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500">Проскальзывание</div>
            <select
              aria-label="Проскальзывание"
              className="mt-0.5 w-full bg-transparent font-mono text-xs text-zinc-800 outline-none disabled:opacity-50"
              value={metrics.slippageBps}
              onChange={(event) => metrics.onSlippageChange(Number(event.target.value))}
              disabled={metrics.slippageDisabled}
            >
              {metrics.slippageOptions.map((value) => (
                <option key={value} value={value}>
                  {(value / 100).toFixed(2)}%
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}

      <div className="mt-3 rounded-xl border border-zinc-200/70 bg-white/75 p-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
          {subblockTitle}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
          {subblockRows.map((row) => (
            <div key={row.label} className="min-w-0">
              <div className="text-[10px] text-zinc-500">{row.label}</div>
              <div
                className={cn(
                  'mt-0.5 break-words font-mono text-xs font-semibold',
                  row.tone === 'positive'
                    ? 'text-positive'
                    : row.tone === 'negative'
                      ? 'text-negative'
                      : 'text-zinc-800',
                )}
              >
                {row.value}
              </div>
            </div>
          ))}
        </div>
        {subblockExtra ? <div className="mt-2">{subblockExtra}</div> : null}
      </div>

      {previewError ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
          <span className="min-w-0">{previewError}</span>
          {onRetryPreview ? (
            <button
              type="button"
              onClick={onRetryPreview}
              disabled={previewFetching}
              className="shrink-0 font-medium underline-offset-2 hover:underline disabled:opacity-50"
            >
              {previewFetching ? '…' : 'Обновить'}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
