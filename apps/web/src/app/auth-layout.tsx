import { NexterLogo } from '@/components/nexter-logo';
import { Outlet } from '@tanstack/react-router';
import { AuthVisualProvider } from '@/features/auth/auth-visual';
import { useInputActivity } from '@/lib/use-input-activity';

function AuthFrame() {
  const inputActivity = useInputActivity();

  return (
    <div className="auth-shell">
      <main className="auth-stage" onInput={inputActivity.onInput}>
        <NexterLogo typing={inputActivity.typing} className="auth-logo" />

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
