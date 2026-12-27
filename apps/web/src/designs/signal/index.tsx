import type { DesignModule } from '../contract';
import { SignalAuthLayout } from './auth-layout';
import { SignalShell } from './shell';

export const design: DesignModule = {
  Shell: SignalShell,
  AuthLayout: SignalAuthLayout,
};
