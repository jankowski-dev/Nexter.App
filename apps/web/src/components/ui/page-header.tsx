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
  return (
    <div className="ui-page-header flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="ui-page-title text-3xl font-semibold tracking-tight text-zinc-900">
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
