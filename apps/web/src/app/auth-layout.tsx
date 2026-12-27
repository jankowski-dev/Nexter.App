import { AuthVisualProvider } from '@/features/auth/auth-visual';
import { SignalAuthLayout } from './signal-auth-layout';

export function AuthLayout() {
  return (
    <AuthVisualProvider>
      <SignalAuthLayout />
    </AuthVisualProvider>
  );
}
