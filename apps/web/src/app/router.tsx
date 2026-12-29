import { DashboardPage } from '@/features/dashboard/dashboard-page';
import { FinanceAccountsRoute, FinancePage } from '@/features/finance/finance-page';
import { ImportPage } from '@/features/import/import-page';
import { LoginPage } from '@/features/auth/login-page';
import { RecoveryPage } from '@/features/auth/recovery-page';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { Setup2faPage } from '@/features/auth/setup-2fa-page';
import { SetupPage } from '@/features/auth/setup-page';
import { TwoFactorPage } from '@/features/auth/two-factor-page';
import { TradeDetailPage } from '@/features/trades/trade-detail-page';
import { TradingPage } from '@/features/trading/trading-page';
import { TasksPage } from '@/features/tasks/tasks-page';
import { NotesPage } from '@/features/notes/notes-page';
import { VaultPage } from '@/features/vault/vault-page';
import { FilesPage } from '@/features/files/files-page';
import { AccountingSettingsPage } from '@/features/settings/accounting-settings-page';
import { AccountsSettingsPage } from '@/features/settings/accounts-settings-page';
import { BotsSettingsPage } from '@/features/settings/bots-settings-page';
import { StrategiesSettingsPage } from '@/features/settings/strategies-settings-page';
import { DataSettingsPage } from '@/features/settings/data-settings-page';
import { ExportSettingsPage } from '@/features/settings/export-settings-page';
import { GeneralSettingsPage } from '@/features/settings/general-settings-page';
import { FinanceSettingsPage } from '@/features/settings/finance-settings-page';
import { ViberSettingsPage } from '@/features/settings/viber-settings-page';
import { DiagnosticsSettingsPage } from '@/features/settings/diagnostics-settings-page';
import { MarketSettingsPage } from '@/features/settings/market-settings-page';
import { NotificationsSettingsPage } from '@/features/settings/notifications-settings-page';
import { TasksSettingsPage } from '@/features/settings/tasks-settings-page';
import { TokensSettingsPage } from '@/features/settings/tokens-settings-page';
import { TradingSettingsPage } from '@/features/settings/trading-settings-page';
import { AiSettingsPage } from '@/features/settings/ai-settings-page';
import { AuditSettingsPage } from '@/features/settings/audit-settings-page';
import { DataQualityPage } from '@/features/settings/data-quality-page';
import { InterfaceSettingsPage } from '@/features/settings/interface-settings-page';
import { SecuritySettingsPage } from '@/features/settings/security-settings-page';
import { SettingsRouteFrame } from '@/features/settings/signal-settings-frame';
import { SystemStatusPage } from '@/features/settings/system-status-page';
import { Button } from '@/components/ui/button';
import { LoadingRows } from '@/components/ui/states';
import { Suspense, lazy } from 'react';
import { ApiError, fetchMe } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Navigate,
  Outlet,
  redirect,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { DesignGalleryPage } from '@/designs/gallery';
import { AuthLayout } from './auth-layout';
import { RootLayout } from './root-layout';

const HealthPage = lazy(() =>
  import('@/features/health/health-page').then((module) => ({ default: module.HealthPage })),
);

function LazyHealthPage({ tab }: { tab: 'nutrition' | 'workouts' | 'habits' | 'statistics' }) {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <HealthPage tab={tab} />
    </Suspense>
  );
}

function RouteError({ error, reset }: ErrorComponentProps) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Произошла ошибка. Повторите попытку.';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 px-6">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-zinc-900">Не удалось загрузить страницу</h1>
        <p className="mt-2 text-sm text-zinc-600">{message}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => reset()}>Повторить</Button>
          <Button variant="secondary" asChild>
            <Link to="/dashboard">На дашборд</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function RouteNotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 px-6">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-zinc-900">Страница не найдена</h1>
        <p className="mt-2 text-sm text-zinc-600">Такой страницы нет или она была перемещена.</p>
        <div className="mt-5 flex justify-center">
          <Button asChild>
            <Link to="/dashboard">На дашборд</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function RootOutlet() {
  return <Outlet />;
}

function SettingsNotesFallback() {
  return <Navigate to="/settings/tasks" replace />;
}

function parseSettingsGroupSearch(search: Record<string, unknown>): { group?: string } {
  return {
    group: typeof search.group === 'string' && search.group.length > 0 ? search.group : undefined,
  };
}

const rootRoute = createRootRoute({
  component: RootOutlet,
});

const authLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth',
  component: AuthLayout,
});

const loginRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/login',
  component: LoginPage,
});

const setupRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/setup',
  component: SetupPage,
});

const setup2faRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/setup-2fa',
  component: Setup2faPage,
});

const twoFactorRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/2fa',
  component: TwoFactorPage,
});

const recoveryRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/recovery',
  component: RecoveryPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
});

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async () => {
    try {
      const cachedMe = queryClient.getQueryData<{
        requires2fa?: boolean;
        requires2faSetup?: boolean;
      }>(['me']);
      const pendingSecondFactor = Boolean(cachedMe?.requires2fa || cachedMe?.requires2faSetup);
      const me = await queryClient.fetchQuery({
        queryKey: ['me'],
        queryFn: fetchMe,
        staleTime: pendingSecondFactor ? 0 : 30_000,
        retry: false,
      });

      if (me.requires2faSetup) {
        throw redirect({ to: '/setup-2fa' });
      }

      if (me.requires2fa) {
        throw redirect({ to: '/2fa' });
      }

      return { me };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'AUTH_REQUIRED') {
        throw redirect({ to: '/login' });
      }
      throw error;
    }
  },
  component: RootLayout,
});

const designLabRoute = import.meta.env.DEV
  ? createRoute({
      getParentRoute: () => rootRoute,
      path: '/_design',
      component: DesignGalleryPage,
    })
  : null;

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
});

const dashboardRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/dashboard',
  component: DashboardPage,
});

const tradingOverviewRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading',
  component: () => <TradingPage tab="overview" />,
});

const tradingOverviewAliasRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/overview',
  component: () => <TradingPage tab="overview" />,
});

const tradingTokensRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/tokens',
  component: () => <TradingPage tab="tokens" />,
});

const tradingOrdersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/orders',
  component: () => <TradingPage tab="orders" />,
});

const tradingJournalRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/journal',
  component: () => <TradingPage tab="journal" />,
});

const tradingOperationsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/operations',
  beforeLoad: () => {
    throw redirect({ to: '/trading/journal' });
  },
});

const tradingStatisticsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/statistics',
  component: () => <TradingPage tab="statistics" />,
});

const tradingRobotsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/robots',
  component: () => <TradingPage tab="robots" />,
});

const tradingSandboxRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/sandbox',
  component: () => <TradingPage tab="sandbox" />,
});

const tradingTradeDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/trading/trades/$tradeId',
  component: TradeDetailPage,
});

const tasksRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/tasks',
  component: TasksPage,
});

const notesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/notes',
  component: NotesPage,
});

const secretsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/secrets',
  component: VaultPage,
});

const filesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/files',
  component: FilesPage,
});

const healthRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/health',
  beforeLoad: () => {
    throw redirect({ to: '/health/nutrition' });
  },
});

const healthNutritionRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/health/nutrition',
  component: () => <LazyHealthPage tab="nutrition" />,
});

const healthWorkoutsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/health/workouts',
  component: () => <LazyHealthPage tab="workouts" />,
});

const healthHabitsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/health/habits',
  component: () => <LazyHealthPage tab="habits" />,
});

const healthStatisticsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/health/statistics',
  component: () => <LazyHealthPage tab="statistics" />,
});

const importRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/import',
  component: ImportPage,
});

const financeRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance',
  component: () => <FinancePage tab="overview" />,
});

const financeOverviewRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance/overview',
  component: () => <FinancePage tab="overview" />,
});

const financeJournalRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance/journal',
  component: () => <FinancePage tab="journal" />,
});

const financeOperationsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance/operations',
  beforeLoad: () => {
    throw redirect({ to: '/finance/journal' });
  },
});

const financeAccountsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance/accounts',
  validateSearch: (search: Record<string, unknown>): { section?: 'categories' } => ({
    section: search.section === 'categories' ? 'categories' : undefined,
  }),
  component: FinanceAccountsRoute,
});

const financeCategoriesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance/categories',
  beforeLoad: () => {
    throw redirect({ to: '/finance/accounts', search: { section: 'categories' } });
  },
});

const financeStatisticsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/finance/statistics',
  validateSearch: (search: Record<string, unknown>): { view?: 'crypto' } => ({
    view: search.view === 'crypto' ? 'crypto' : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.view === 'crypto') {
      throw redirect({ to: '/trading/statistics' });
    }
  },
  component: () => <FinancePage tab="statistics" />,
});

const swapRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/swap',
  beforeLoad: () => {
    throw redirect({ to: '/trading' });
  },
});

const settingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings',
  beforeLoad: () => {
    throw redirect({ to: '/settings/interface' });
  },
});

const securitySettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/security',
  component: () => (
    <SettingsRouteFrame section="security">
      <SecuritySettingsPage />
    </SettingsRouteFrame>
  ),
});

const interfaceSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/interface',
  component: () => (
    <SettingsRouteFrame section="interface">
      <InterfaceSettingsPage />
    </SettingsRouteFrame>
  ),
});

const aiSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/ai',
  component: () => (
    <SettingsRouteFrame section="ai">
      <AiSettingsPage />
    </SettingsRouteFrame>
  ),
});

const accountsSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/accounts',
  component: () => (
    <SettingsRouteFrame section="accounts">
      <AccountsSettingsPage />
    </SettingsRouteFrame>
  ),
});

const auditSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/audit',
  component: () => (
    <SettingsRouteFrame section="audit">
      <AuditSettingsPage />
    </SettingsRouteFrame>
  ),
});

const systemSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/system',
  component: () => (
    <SettingsRouteFrame section="system">
      <SystemStatusPage />
    </SettingsRouteFrame>
  ),
});

const dataQualityRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/data-quality',
  component: () => (
    <SettingsRouteFrame section="data-quality">
      <DataQualityPage />
    </SettingsRouteFrame>
  ),
});

const generalSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/general',
  component: () => (
    <SettingsRouteFrame section="general">
      <GeneralSettingsPage />
    </SettingsRouteFrame>
  ),
});

const accountingSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/accounting',
  component: () => (
    <SettingsRouteFrame section="accounting">
      <AccountingSettingsPage />
    </SettingsRouteFrame>
  ),
});

const financeSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/finance',
  component: () => (
    <SettingsRouteFrame section="finance">
      <FinanceSettingsPage />
    </SettingsRouteFrame>
  ),
});

const marketSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/market',
  component: () => (
    <SettingsRouteFrame section="market">
      <MarketSettingsPage />
    </SettingsRouteFrame>
  ),
});

const tradingSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/trading',
  validateSearch: parseSettingsGroupSearch,
  component: () => (
    <SettingsRouteFrame section="trading">
      <TradingSettingsPage />
    </SettingsRouteFrame>
  ),
});

const botsSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/bots',
  component: () => (
    <SettingsRouteFrame section="bots">
      <BotsSettingsPage />
    </SettingsRouteFrame>
  ),
});

const tokensSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/tokens',
  component: () => (
    <SettingsRouteFrame section="tokens">
      <TokensSettingsPage />
    </SettingsRouteFrame>
  ),
});

const strategiesSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/strategies',
  component: () => (
    <SettingsRouteFrame section="strategies">
      <StrategiesSettingsPage />
    </SettingsRouteFrame>
  ),
});

const tasksSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/tasks',
  component: () => (
    <SettingsRouteFrame section="tasks">
      <TasksSettingsPage />
    </SettingsRouteFrame>
  ),
});

const settingsNotesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/notes',
  component: SettingsNotesFallback,
});

const notificationsSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/notifications',
  validateSearch: parseSettingsGroupSearch,
  component: () => (
    <SettingsRouteFrame section="notifications">
      <NotificationsSettingsPage />
    </SettingsRouteFrame>
  ),
});

const exportSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/export',
  component: () => (
    <SettingsRouteFrame section="export">
      <ExportSettingsPage />
    </SettingsRouteFrame>
  ),
});

const viberSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/viber',
  component: () => (
    <SettingsRouteFrame section="viber">
      <ViberSettingsPage />
    </SettingsRouteFrame>
  ),
});

const dataSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/data',
  validateSearch: parseSettingsGroupSearch,
  component: () => (
    <SettingsRouteFrame section="data">
      <DataSettingsPage />
    </SettingsRouteFrame>
  ),
});

const diagnosticsSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings/diagnostics',
  component: () => (
    <SettingsRouteFrame section="diagnostics">
      <DiagnosticsSettingsPage />
    </SettingsRouteFrame>
  ),
});

const routeTree = rootRoute.addChildren([
  authLayoutRoute.addChildren([
    loginRoute,
    setupRoute,
    setup2faRoute,
    twoFactorRoute,
    recoveryRoute,
    resetPasswordRoute,
  ]),
  indexRoute,
  ...(designLabRoute ? [designLabRoute] : []),
  appLayoutRoute.addChildren([
    dashboardRoute,
    tradingOverviewRoute,
    tradingOverviewAliasRoute,
    tradingTokensRoute,
    tradingOrdersRoute,
    tradingJournalRoute,
    tradingStatisticsRoute,
    tradingOperationsRoute,
    tradingRobotsRoute,
    tradingSandboxRoute,
    tradingTradeDetailRoute,
    tasksRoute,
    notesRoute,
    secretsRoute,
    filesRoute,
    healthRoute,
    healthNutritionRoute,
    healthWorkoutsRoute,
    healthHabitsRoute,
    healthStatisticsRoute,
    importRoute,
    financeRoute,
    financeOverviewRoute,
    financeJournalRoute,
    financeOperationsRoute,
    financeAccountsRoute,
    financeCategoriesRoute,
    financeStatisticsRoute,
    swapRoute,
    settingsRoute,
    securitySettingsRoute,
    interfaceSettingsRoute,
    aiSettingsRoute,
    accountsSettingsRoute,
    auditSettingsRoute,
    systemSettingsRoute,
    dataQualityRoute,
    generalSettingsRoute,
    accountingSettingsRoute,
    financeSettingsRoute,
    exportSettingsRoute,
    viberSettingsRoute,
    marketSettingsRoute,
    tradingSettingsRoute,
    botsSettingsRoute,
    tokensSettingsRoute,
    strategiesSettingsRoute,
    tasksSettingsRoute,
    settingsNotesRoute,
    notificationsSettingsRoute,
    dataSettingsRoute,
    diagnosticsSettingsRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
