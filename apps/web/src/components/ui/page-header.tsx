import { useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const studio = useStudioDesign();
  return (
    <div className="ui-page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1
          className={cn(
            'ui-page-title tracking-tight text-zinc-900',
            studio ? 'text-[32px] font-medium tracking-[-0.025em]' : 'text-3xl font-semibold',
          )}
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="ui-page-subtitle mt-1.5 max-w-3xl text-sm text-zinc-500">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="ui-page-actions flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
