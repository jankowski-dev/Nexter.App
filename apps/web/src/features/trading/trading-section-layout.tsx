import { PageHeader } from '@/components/ui/page-header';
import type { ReactNode } from 'react';

/**
 * Shared Trading section frame for UI 2.0 (non-Signal / Studio).
 *
 * Signal pages render `SignalPageFrame` instead; this layout renders the
 * standard title row, underline tabs row and optional filter row.
 */
export function TradingSectionLayout({
  // Kept for call sites that still pass a tab title; the shared header keeps "Trading".
  pageTitle: _pageTitle = 'Обзор',
  sectionTabs,
  headerActions,
  tabActions,
  filters,
  children,
}: {
  pageTitle?: string;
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
