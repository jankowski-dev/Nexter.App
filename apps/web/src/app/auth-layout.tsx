import { DesignScreen, useOptionalDesign } from '@/designs/provider';
import { resolveDesignScreenId } from '@/designs/screens';
import { AuthVisualProvider } from '@/features/auth/auth-visual';
import { Outlet, useRouterState } from '@tanstack/react-router';

export function AuthLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const design = useOptionalDesign();
  const Layout = design?.module.AuthLayout;
  const content = <DesignScreen id={resolveDesignScreenId(pathname)} fallback={<Outlet />} />;

  return (
    <AuthVisualProvider>
      {Layout ? <Layout>{content}</Layout> : <div className="min-h-dvh">{content}</div>}
    </AuthVisualProvider>
  );
}
