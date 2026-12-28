import { applySignalPreferences } from '@/lib/ui-preferences';
import type { DesignModule } from '../contract';
import { SignalLabAuthLayout } from './auth-layout';
import { SignalLabShell } from './shell';
import './styles.css';

// Signal's preference layer (accent/density/ticker/motion) is applied by the
// core only for the built-in `signal` design. The editable copy applies the
// same preferences itself so it starts visually 1:1 with Signal.
if (typeof document !== 'undefined') {
  applySignalPreferences();
}

export const design: DesignModule = {
  Shell: SignalLabShell,
  AuthLayout: SignalLabAuthLayout,
};
