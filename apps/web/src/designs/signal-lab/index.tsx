import { applySignalPreferences } from '@/lib/ui-preferences';
import type { DesignModule } from '../contract';
import { SignalLabAuthLayout } from './auth-layout';
import { SignalLabLoginScreen } from './auth/login-screen';
import { SignalLabTwoFactorScreen } from './auth/two-factor-screen';
import { SignalLabFilesScreen } from './files/files-screen';
import {
  SignalLabSettingsLegacyRedirect,
  SignalLabSettingsScreen,
} from './settings/settings-screen';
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
  screens: {
    'auth.login': SignalLabLoginScreen,
    'auth.2fa': SignalLabTwoFactorScreen,
    files: SignalLabFilesScreen,
    'settings.general': SignalLabSettingsScreen,
    'settings.interface': SignalLabSettingsScreen,
    'settings.tasks': SignalLabSettingsScreen,
    'settings.notes': SignalLabSettingsScreen,
    'settings.trading': SignalLabSettingsScreen,
    'settings.finance': SignalLabSettingsScreen,
    'settings.notifications': SignalLabSettingsScreen,
    'settings.ai': SignalLabSettingsScreen,
    'settings.data': SignalLabSettingsScreen,
    'settings.security': SignalLabSettingsScreen,
    'settings.market': SignalLabSettingsLegacyRedirect,
    'settings.tokens': SignalLabSettingsLegacyRedirect,
    'settings.bots': SignalLabSettingsLegacyRedirect,
    'settings.viber': SignalLabSettingsLegacyRedirect,
    'settings.export': SignalLabSettingsLegacyRedirect,
  },
};
