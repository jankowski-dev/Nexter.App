import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import { FinanceIcon, type FinanceIconName } from './finance-icons';
import {
  financeMoney,
  financeMonthTitle,
  formatSignedBase,
  type FinanceExpenseBreakdownItem,
} from './finance-view-model';

type Tone = 'violet' | 'green' | 'rose' | 'sky' | 'amber';

export function FinanceIconTile({
  tone = 'violet',
  icon,
  className,
}: {
  tone?: Tone;
  icon: FinanceIconName;
  className?: string;
}) {
  return (
    <span className={cn('icon-tile', tone !== 'violet' && tone, className)}>
      <FinanceIcon name={icon} />
    </span>
  );
}

export function FinanceCardHead({
  tone = 'violet',
  icon,
  title,
  subtitle,
  actions,
}: {
  tone?: Tone;
  icon: FinanceIconName;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="card-head">
      <div className="card-title-wrap">
        <FinanceIconTile tone={tone} icon={icon} />
        <div>
          <h2 className="card-title">{title}</h2>
          {subtitle ? <div className="card-sub">{subtitle}</div> : null}
        </div>
      </div>
      {actions}
    </div>
  );
}

export function FinanceMonthStepper({
  month,
  onPrev,
  onNext,
  disableNext,
  disablePrev,
}: {
  month: string;
  onPrev: () => void;
  onNext: () => void;
  disableNext?: boolean;
  disablePrev?: boolean;
}) {
  return (
    <div className="month-stepper" aria-label="Месяц">
      <button type="button" aria-label="Предыдущий месяц" onClick={onPrev} disabled={disablePrev}>
        <ChevronLeftIcon className="h-4 w-4" />
      </button>
      <span>{financeMonthTitle(month)}</span>
      <button type="button" aria-label="Следующий месяц" onClick={onNext} disabled={disableNext}>
        <ChevronRightIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

export function FinanceCategoryList({
  items,
  emptyText = 'За период нет расходов',
  variant = 'default',
}: {
  items: readonly FinanceExpenseBreakdownItem[];
  emptyText?: string;
  variant?: 'default' | 'signal';
}) {
  if (items.length === 0) {
    return <div className="empty-state">{emptyText}</div>;
  }

  if (variant === 'signal') {
    return (
      <div className="sf-cat-list">
        {items.map((item) => (
          <div className="sf-cat-row" key={item.key}>
            <i className="sf-cat-dot" style={{ background: item.hex }} />
            <span className="sf-cat-name">{item.name}</span>
            <span className="sf-cat-bar">
              <i
                style={{
                  width: `${Math.max(3, Math.min(100, item.percent))}%`,
                  background: item.hex,
                }}
              />
            </span>
            <span className="sf-cat-val">{financeMoney(item.amountBase, 'BYN')}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="cat-list-full">
      {items.map((item) => (
        <div className="cat-row" key={item.key}>
          <div className="cat-row-head">
            <i className="dot" style={{ background: item.hex }} />
            <span>{item.name}</span>
            <b>{financeMoney(item.amountBase, 'BYN')}</b>
            <em>{Math.round(item.percent)}%</em>
          </div>
          <div className="cat-row-track">
            <span
              style={{
                width: `${Math.max(3, Math.min(100, item.percent))}%`,
                background: item.hex,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function FinanceDeltaChip({
  delta,
  formatter = formatSignedBase,
  inverse = false,
  flatLabel = 'весь период',
}: {
  delta: number | null;
  formatter?: (value: number) => string;
  inverse?: boolean;
  flatLabel?: string;
}) {
  if (delta === null || !Number.isFinite(delta)) {
    return <span className="delta-chip flat">{flatLabel}</span>;
  }
  const good = inverse ? delta < 0 : delta > 0;
  const bad = inverse ? delta > 0 : delta < 0;
  const cls = good ? 'up' : bad ? 'down' : 'flat';
  return (
    <span className={cn('delta-chip', cls)}>
      {delta > 0 ? (
        <FinanceIcon name="arrowUp" className="h-3 w-3" />
      ) : delta < 0 ? (
        <FinanceIcon name="arrowDown" className="h-3 w-3" />
      ) : null}
      {formatter(delta)}
    </span>
  );
}

export function FinanceInfoLine({ children }: { children: ReactNode }) {
  return (
    <div className="info-line">
      <FinanceIcon name="info" className="h-4 w-4" />
      <span>{children}</span>
    </div>
  );
}
