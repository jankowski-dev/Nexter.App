import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'ui-card rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03),0_12px_32px_-24px_rgba(16,24,40,0.35)]',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('mb-3 flex items-start justify-between gap-3', className)} {...props} />
  );
}

export function InfoHint({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn('ui-hint group relative inline-flex shrink-0 align-middle', className)}>
      <span
        tabIndex={0}
        role="img"
        aria-label={`Подсказка: ${text}`}
        className="ui-hint-icon flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-zinc-300 text-[10px] font-semibold leading-none text-zinc-500 transition-colors hover:border-zinc-400 hover:text-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
      >
        i
      </span>
      <span
        role="tooltip"
        className="ui-tooltip pointer-events-none invisible absolute left-full top-1/2 z-50 ml-2 w-64 max-w-[min(16rem,calc(100vw-2rem))] -translate-y-1/2 rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-left text-[11px] font-normal leading-4 text-white opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}

export function CardTitle({
  className,
  hint,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { hint?: string }) {
  return (
    <h2
      className={cn(
        'ui-card-title flex items-center gap-1.5 text-sm font-medium text-zinc-600',
        className,
      )}
      {...props}
    >
      {children}
      {hint ? <InfoHint text={hint} /> : null}
    </h2>
  );
}

export function CardValue({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('font-mono text-2xl font-semibold tabular-nums text-zinc-900', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-2 text-sm text-zinc-500', className)} {...props} />;
}
