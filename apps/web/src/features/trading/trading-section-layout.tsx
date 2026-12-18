import { PageHeader } from '@/components/ui/page-header';
import type { ReactNode } from 'react';

/**
 * Shared Trading section frame for UI 2.0.
 *
 * Every Trading tab renders the same title row, underline tabs row and optional
 * filter row with fixed 16px vertical gaps, so switching tabs keeps the page
 * geometry stable.
 */
export function TradingSectionLayout({
  sectionTabs,
  headerActions,
  tabActions,
  filters,
  children,
}: {
  sectionTabs: ReactNode;
  headerActions?: ReactNode;
  tabActions?: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="trading-section-layout space-y-4">
      <PageHeader title="Trading" actions={headerActions} />
      <div data-trading-tabs-row className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">{sectionTabs}</div>
        {tabActions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{tabActions}</div>
        ) : null}
      </div>
      {filters ? (
        <div data-trading-filters className="flex flex-wrap items-center gap-2">
          {filters}
        </div>
      ) : null}
      <div data-trading-content className="min-w-0">
        {children}
      </div>
    </div>
  );
}
