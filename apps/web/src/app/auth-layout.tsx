import { NexterLogo } from '@/components/nexter-logo';
import { Outlet } from '@tanstack/react-router';
import { AuthVisualProvider } from '@/features/auth/auth-visual';

function AuthFrame() {
  return (
    <div className="auth-shell">
      <main className="auth-stage">
        <NexterLogo continuous className="auth-logo" />

        <div className="auth-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function AuthLayout() {
  return (
    <AuthVisualProvider>
      <AuthFrame />
    </AuthVisualProvider>
  );
}
