import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { NavIcon } from '@/components/nav-icon';
import { formatDateTime, formatRelativeTime, pnlTone } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Notification } from '@nexter/contracts';
import type { ReactNode } from 'react';
import { closedTradePnl } from './notification-pnl';

interface NotificationVisual {
  icon: ReactNode;
  tileClass: string;
  iconName: string;
}

function RobotOffIcon() {
  return (
    <span className="relative inline-flex">
      <NavIcon name="testing" className="h-4 w-4" />
      <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold leading-none text-white">
        ×
      </span>
    </span>
  );
}

const visuals: Record<string, NotificationVisual> = {
  bot_trade_closed: {
    icon: <NavIcon name="testing" className="h-4 w-4" />,
    tileClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    iconName: 'robot',
  },
  bot_positions_closed: {
    icon: <NavIcon name="testing" className="h-4 w-4" />,
    tileClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    iconName: 'robot',
  },
  trade_closed: {
    icon: <NavIcon name="portfolio" className="h-4 w-4" />,
    tileClass: 'border-sky-200 bg-sky-50 text-sky-700',
    iconName: 'trade',
  },
  bot_stopped: {
    icon: <RobotOffIcon />,
    tileClass: 'border-rose-200 bg-rose-50 text-rose-700',
    iconName: 'robot-off',
  },
  viber_test: {
    icon: <NavIcon name="settings" className="h-4 w-4" />,
    tileClass: 'border-amber-200 bg-amber-50 text-amber-700',
    iconName: 'gear',
  },
  system: {
    icon: <NavIcon name="settings" className="h-4 w-4" />,
    tileClass: 'border-amber-200 bg-amber-50 text-amber-700',
    iconName: 'gear',
  },
  technical: {
    icon: <NavIcon name="settings" className="h-4 w-4" />,
    tileClass: 'border-amber-200 bg-amber-50 text-amber-700',
    iconName: 'gear',
  },
  long_operation: {
    icon: <NavIcon name="settings" className="h-4 w-4" />,
    tileClass: 'border-amber-200 bg-amber-50 text-amber-700',
    iconName: 'gear',
  },
};

const fallback: NotificationVisual = {
  icon: <NavIcon name="notifications" className="h-4 w-4" />,
  tileClass: 'border-sky-200 bg-sky-50 text-sky-700',
  iconName: 'bell',
};

export function notificationVisual(type: string): NotificationVisual {
  return visuals[type] ?? fallback;
}

export function NotificationRow({
  notification,
  compact = false,
  showLink = true,
}: {
  notification: Notification;
  compact?: boolean;
  showLink?: boolean;
}) {
  const visual = notificationVisual(notification.type);
  const pnl = closedTradePnl(notification.type, notification.payload);
  const [bodyHead, ...bodyTail] = (notification.body ?? '').split(' · ');

  return (
    <Card
      data-notification-row={notification.id}
      className={cn(
        compact ? 'flex h-full items-center overflow-hidden px-2.5 py-1.5' : 'p-4',
        notification.readAt ? '' : 'border-emerald-200 bg-emerald-50/60',
      )}
    >
      <div className={cn('flex w-full gap-3', compact ? 'items-center' : 'items-start')}>
        <span
          data-icon={visual.iconName}
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-xl border',
            compact ? 'h-8 w-8' : 'h-10 w-10',
            visual.tileClass,
          )}
        >
          {visual.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div
            className={cn('flex items-center gap-2', compact ? 'min-w-0 flex-nowrap' : 'flex-wrap')}
          >
            <span
              className={cn(
                'text-zinc-900',
                compact ? 'truncate text-sm font-semibold' : 'font-medium',
              )}
            >
              {notification.title}
            </span>
            {notification.readAt ? null : (
              <Badge tone="success" className="shrink-0">
                новое
              </Badge>
            )}
            <span
              className={cn(
                'text-xs text-zinc-500',
                compact && 'ml-auto shrink-0 text-[11px] leading-4',
              )}
              title={
                compact
                  ? formatDateTime(notification.createdAt)
                  : formatRelativeTime(notification.createdAt)
              }
            >
              {compact
                ? formatRelativeTime(notification.createdAt)
                : formatDateTime(notification.createdAt)}
            </span>
          </div>
          {notification.body ? (
            <p
              className={cn(
                compact ? 'mt-0.5 truncate text-[11px] leading-4' : 'mt-1 text-sm leading-6',
                pnl ? pnlTone(pnl) : 'text-zinc-600',
              )}
            >
              {bodyHead}
              {bodyTail.length > 0 ? (
                <span className="text-zinc-600"> · {bodyTail.join(' · ')}</span>
              ) : null}
            </p>
          ) : null}
          {showLink && notification.href ? (
            <a
              href={notification.href}
              className="mt-2 inline-block text-xs font-medium text-emerald-800 hover:text-emerald-700"
            >
              Открыть
            </a>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
