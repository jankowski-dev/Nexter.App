import { CardTitle } from '@/components/ui/card';
import { NavIcon, type NavIconName } from '@/components/nav-icon';
import type { ReactNode } from 'react';

export function DashboardSectionTitle({
  icon,
  title,
  actions,
}: {
  icon: NavIconName;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <span
          data-section-icon={icon}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700"
        >
          <NavIcon name={icon} className="h-4 w-4" />
        </span>
        <CardTitle>{title}</CardTitle>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">{actions}</div>
      ) : null}
    </div>
  );
}
