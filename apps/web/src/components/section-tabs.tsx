import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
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
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      <SegmentedControl
        value={value}
        options={tabs}
        onChange={onChange}
        ariaLabel={ariaLabel}
        role="tablist"
      />
    </>
  );
}
