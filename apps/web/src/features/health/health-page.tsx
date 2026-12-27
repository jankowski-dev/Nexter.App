import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Link } from '@tanstack/react-router';
import { isHealthEnabled } from './health-flag';
import { HealthHabitsPage } from './health-habits';
import { HealthNutritionPage } from './health-nutrition';
import { HealthStatisticsPage } from './health-statistics';
import { HealthWorkoutsPage } from './health-workouts';
import './health.css';

export type HealthPageTab = 'nutrition' | 'workouts' | 'habits' | 'statistics';

export function HealthPage({ tab }: { tab: HealthPageTab }) {
  if (!isHealthEnabled()) return <HealthDisabledPage />;
  if (tab === 'nutrition') return <HealthNutritionPage />;
  if (tab === 'workouts') return <HealthWorkoutsPage />;
  if (tab === 'habits') return <HealthHabitsPage />;
  return <HealthStatisticsPage />;
}

function HealthDisabledPage() {
  return (
    <div className="health-page health-page--disabled space-y-4">
      <PageHeader title="Здоровье" />
      <Card className="health-disabled-card">
        <span className="health-disabled-icon">
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 20s-7-4.2-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.8 12 20 12 20z" />
          </svg>
        </span>
        <h2>Раздел отключён</h2>
        <p>
          Раздел «Здоровье» сейчас выключен на сервере. Когда он будет включён, здесь появятся
          питание, тренировки, привычки и статистика.
        </p>
        <Button asChild variant="secondary">
          <Link to="/dashboard">На дашборд</Link>
        </Button>
      </Card>
    </div>
  );
}
