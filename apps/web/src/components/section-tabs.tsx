import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Tabs } from '@/components/ui/tabs';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import type { ReactNode } from 'react';

export interface SectionTabOption<T extends string> {
  value: T;
  label: ReactNode;
}

export function SectionTabs<T extends string>({
  title,
  subtitle,
  actions,
  ariaLabel,
  value,
  tabs,
  onChange,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  ariaLabel: string;
  value: T;
  tabs: ReadonlyArray<SectionTabOption<T>>;
  onChange: (value: T) => void;
}): ReactNode {
  const studio = useStudioDesign();
  const financial = useFinancialDesign();
  const ui2 = useUi2Scope();
  return (
    <div className="space-y-2">
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      {ui2 ? (
        <Tabs value={value} options={tabs} onChange={onChange} ariaLabel={ariaLabel} />
      ) : (
        <SegmentedControl
          value={value}
          options={tabs}
          onChange={onChange}
          ariaLabel={ariaLabel}
          role="tablist"
          variant={studio ? 'underline' : financial ? 'financial' : 'default'}
        />
      )}
    </div>
  );
}
