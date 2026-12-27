import { Card } from '@/components/ui/card';
import { ChevronDownIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import { useState, type ReactNode } from 'react';

export function CollapsibleCard({
  title,
  subtitle,
  icon,
  action,
  defaultOpen = false,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card className={cn('p-4', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? <span className="shrink-0">{icon}</span> : null}
          <div className="min-w-0">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
              className="robot-collapse-btn flex items-center gap-1.5 text-left text-sm font-medium text-zinc-600"
            >
              <span>{title}</span>
              <ChevronDownIcon
                className={cn(
                  'h-4 w-4 shrink-0 text-zinc-400 transition-transform',
                  open && 'rotate-180',
                )}
                data-state={open ? 'open' : 'closed'}
              />
            </button>
            {subtitle ? (
              <p className="robot-card-sub mt-1 text-xs leading-4 text-zinc-500">{subtitle}</p>
            ) : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {open ? <div className={cn('mt-3', bodyClassName)}>{children}</div> : null}
    </Card>
  );
}
