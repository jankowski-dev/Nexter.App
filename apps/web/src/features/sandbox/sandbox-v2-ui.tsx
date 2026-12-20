import { NavIcon, type NavIconName } from '@/components/nav-icon';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useId, type ReactNode } from 'react';
import type { BotStrategyTemplate, SandboxReplayStatus } from '@nexter/contracts';

export type SandboxV2Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'sky';

const toneClass: Record<SandboxV2Tone, string> = {
  neutral: 'is-neutral',
  primary: 'is-primary',
  success: 'is-success',
  warning: 'is-warning',
  danger: 'is-danger',
  sky: 'is-sky',
};

export function SandboxV2Notice({
  tone = 'neutral',
  children,
  action,
  role,
}: {
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
  children: ReactNode;
  action?: ReactNode;
  role?: 'status' | 'alert';
}) {
  return (
    <div
      className={`sandbox-v2-notice sandbox-v2-notice--${tone}`}
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
    >
      <OmIcon
        name={
          tone === 'success' ? 'check' : tone === 'danger' || tone === 'warning' ? 'alert' : 'info'
        }
        className="sandbox-v2-notice-icon"
      />
      <div className="sandbox-v2-notice-body">{children}</div>
      {action ? <div className="sandbox-v2-notice-action">{action}</div> : null}
    </div>
  );
}

export function SandboxV2TokenMonogram({
  symbol,
  size = 'md',
}: {
  symbol: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const label = symbol.trim().slice(0, 2).toUpperCase() || '?';
  return (
    <span className={`sandbox-v2-monogram sandbox-v2-monogram--${size}`} aria-hidden="true">
      {label}
    </span>
  );
}

export function SandboxV2TokenChip({
  symbol,
  name,
  size = 'md',
}: {
  symbol: string;
  name?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <span
      className={`sandbox-v2-token-chip ${size === 'sm' ? 'sandbox-v2-token-chip--sm' : ''}`}
      title={name ? `${symbol} · ${name}` : symbol}
    >
      <SandboxV2TokenMonogram symbol={symbol} size="sm" />
      <span>{symbol}</span>
    </span>
  );
}

export function SandboxV2ParamFields({
  template,
  values,
  onChange,
}: {
  template: BotStrategyTemplate;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <div className="sandbox-v2-param-grid">
      {template.paramFields.map((field) => (
        <label key={field.key} className="sandbox-v2-param-field">
          <span className="sandbox-v2-field-label">
            {field.label}
            {field.unit ? <small>{field.unit}</small> : null}
          </span>
          {field.type === 'boolean' ? (
            <span className="sandbox-v2-param-switch">
              <Switch
                checked={(values[field.key] ?? 'false') === 'true'}
                onChange={(checked) => onChange(field.key, checked ? 'true' : 'false')}
                label={field.label}
              />
              <span>{(values[field.key] ?? 'false') === 'true' ? 'Да' : 'Нет'}</span>
            </span>
          ) : (
            <span className="sandbox-v2-field-control">
              <Input
                className={field.unit ? 'ui2-unit-input' : undefined}
                type="number"
                inputMode={field.integer ? 'numeric' : 'decimal'}
                min={field.min}
                max={field.max}
                step={field.step ?? (field.integer ? 1 : 'any')}
                value={values[field.key] ?? ''}
                onChange={(event) => onChange(field.key, event.target.value)}
              />
              {field.unit ? <span className="sandbox-v2-field-unit">{field.unit}</span> : null}
            </span>
          )}
          {field.hint ? <span className="sandbox-v2-field-help">{field.hint}</span> : null}
        </label>
      ))}
    </div>
  );
}

function smoothLine(points: ReadonlyArray<readonly [number, number]>): string {
  if (points.length === 0) return '';
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function SandboxV2EquityChart({
  points,
  positive,
  label = 'Кривая капитала',
  className,
}: {
  points: ReadonlyArray<{ clockTime: number; equityUsd: string }>;
  positive: boolean;
  label?: string;
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  if (points.length < 2) {
    return <div className="sandbox-v2-chart-empty">Точек капитала в отчёте нет.</div>;
  }
  const width = 720;
  const height = 168;
  const padX = 8;
  const padTop = 12;
  const padBottom = 10;
  const values = points.map((point) => Number(point.equityUsd));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points.map((point, index) => {
    const x = padX + (index / (points.length - 1)) * (width - padX * 2);
    const y = padTop + (1 - (Number(point.equityUsd) - min) / span) * (height - padTop - padBottom);
    return [x, y] as const;
  });
  const line = smoothLine(coords);
  const first = coords[0];
  const last = coords[coords.length - 1];
  const area = `${line} L${last[0].toFixed(1)},${(height - padBottom).toFixed(1)} L${first[0].toFixed(1)},${(height - padBottom).toFixed(1)} Z`;
  const color = positive ? 'var(--nx-success)' : 'var(--nx-danger)';
  return (
    <svg
      className={cn('sandbox-v2-equity-chart', className)}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((ratio) => {
        const y = padTop + ratio * (height - padTop - padBottom);
        return (
          <line
            key={ratio}
            x1={padX}
            x2={width - padX}
            y1={y.toFixed(1)}
            y2={y.toFixed(1)}
            stroke="var(--nx-chart-grid)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={last[0].toFixed(1)}
        cy={last[1].toFixed(1)}
        r="3.2"
        fill="var(--nx-surface)"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const replayStateIcon: Record<SandboxReplayStatus, { icon: OmIconName; tone: SandboxV2Tone }> = {
  queued: { icon: 'clock', tone: 'sky' },
  running: { icon: 'activity', tone: 'sky' },
  completed: { icon: 'check', tone: 'success' },
  failed: { icon: 'alert', tone: 'danger' },
  cancelled: { icon: 'info', tone: 'neutral' },
};

export function SandboxV2StateIcon({ status }: { status: SandboxReplayStatus }) {
  const meta = replayStateIcon[status];
  return (
    <span className={`sandbox-v2-state-icon ${toneClass[meta.tone]}`}>
      <OmIcon name={meta.icon} />
    </span>
  );
}

export function SandboxV2Kpi({
  icon,
  label,
  value,
  sub,
  tone = 'primary',
  valueClassName,
}: {
  icon: NavIconName;
  label: string;
  value: string;
  sub?: string;
  tone?: SandboxV2Tone;
  valueClassName?: string;
}) {
  return (
    <Card className="sandbox-v2-kpi">
      <span className={`sandbox-v2-kpi-icon ${toneClass[tone]}`}>
        <NavIcon name={icon} />
      </span>
      <div className="sandbox-v2-kpi-body">
        <span className="sandbox-v2-kpi-label">{label}</span>
        <span className={cn('sandbox-v2-kpi-value', valueClassName)}>{value}</span>
        {sub ? <span className="sandbox-v2-kpi-sub">{sub}</span> : null}
      </div>
    </Card>
  );
}

export function SandboxV2Progress({
  percent,
  tone = 'primary',
}: {
  percent: number;
  tone?: SandboxV2Tone;
}) {
  return (
    <span className={`sandbox-v2-progress ${toneClass[tone]}`} aria-hidden="true">
      <i style={{ width: `${Math.max(0, Math.min(100, percent)).toFixed(1)}%` }} />
    </span>
  );
}
