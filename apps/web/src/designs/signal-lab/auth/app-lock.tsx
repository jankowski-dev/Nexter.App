import type { DesignAppLockProps } from '../../contract';
import { FeatherLockSetup } from './app-lock-setup';
import { FeatherLockUnlock } from './app-lock-unlock';

export function SignalLabAppLock({ view }: DesignAppLockProps) {
  return view === 'setup' ? <FeatherLockSetup /> : <FeatherLockUnlock />;
}
