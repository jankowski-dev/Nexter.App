import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CheckIcon } from './icons';

type InlineStatusTone = 'info' | 'success' | 'warning' | 'danger';

const tones: Record<InlineStatusTone, string> = {
  info: 'border-zinc-200 bg-zinc-50 text-zinc-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  danger: 'border-red-200 bg-red-50 text-red-700',
};

export function InlineStatus({
  tone = 'info',
  loading = false,
  children,
  actions,
  className,
}: {
  tone?: InlineStatusTone;
  loading?: boolean;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const text = typeof children === 'string' ? children : undefined;

  return (
    <div
      role="status"
      className={cn(
        'status-enter flex min-h-8 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs',
        tones[tone],
        className,
      )}
    >
      {loading ? (
        <span
          aria-hidden
          className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      ) : tone === 'success' ? (
        <CheckIcon className="h-4 w-4 shrink-0" />
      ) : (
        <span
          aria-hidden
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-semibold"
        >
          {tone === 'warning' || tone === 'danger' ? '!' : 'i'}
        </span>
      )}
      <span className="min-w-0 flex-1 leading-4" title={text}>
        {children}
      </span>
      {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
    </div>
  );
}
