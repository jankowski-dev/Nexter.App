import { PageHeader } from '@/components/ui/page-header';
import { Tabs } from '@/components/ui/tabs';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { HealthIcon, type HealthIconName } from './health-icons';

export type HealthTab = 'nutrition' | 'workouts' | 'habits' | 'statistics';

const HEALTH_TABS: ReadonlyArray<{
  value: HealthTab;
  label: string;
  icon: HealthIconName;
}> = [
  { value: 'nutrition', label: 'Питание', icon: 'utensils' },
  { value: 'workouts', label: 'Тренировки', icon: 'dumbbell' },
  { value: 'habits', label: 'Привычки', icon: 'check' },
  { value: 'statistics', label: 'Статистика', icon: 'pulse' },
];

export function healthRoute(tab: HealthTab): string {
  return `/health/${tab}`;
}

export function HealthSectionFrame({
  activeTab,
  actions,
  children,
}: {
  activeTab: HealthTab;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();

  return (
    <div className="health-page space-y-4">
      <PageHeader title="Здоровье" />
      <div className="health-tabs-row">
        <div className="health-tabs">
          <Tabs
            value={activeTab}
            ariaLabel="Разделы здоровья"
            onChange={(next) => void navigate({ to: healthRoute(next) })}
            options={HEALTH_TABS.map((tab) => ({
              value: tab.value,
              label: (
                <span className="health-tab-label">
                  <HealthIcon name={tab.icon} className="h-4 w-4" />
                  {tab.label}
                </span>
              ),
            }))}
          />
        </div>
        {actions ? <div className="health-tabs-actions">{actions}</div> : null}
      </div>
      <div className="health-content min-w-0">{children}</div>
    </div>
  );
}
