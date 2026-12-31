import type { NavIconName } from '@/components/nav-icon';
import type { ComponentType, ReactNode } from 'react';
import type { DesignScreenId } from './screens';

export type DesignThemeMode = 'light' | 'dark';

export interface DesignThemePreview {
  background: string;
  surface: string;
  accent: string;
}

export interface DesignManifest {
  id: string;
  name: string;
  description: string;
  version: string;
  themes: readonly DesignThemeMode[];
  themePreview?: Partial<Record<DesignThemeMode, DesignThemePreview>>;
}

export interface DesignNavigationItem {
  to: string;
  label: string;
  icon: NavIconName;
}

export interface DesignShellProps {
  pathname: string;
  refreshing: boolean;
  unreadCount: number;
  onLogout: () => void | Promise<void>;
  navigation: readonly DesignNavigationItem[];
  notifications: ReactNode;
  children: ReactNode;
}

export interface DesignAuthLayoutProps {
  children: ReactNode;
}

export interface DesignScreenProps {
  screenId: DesignScreenId;
}

export type DesignScreenComponent = ComponentType<DesignScreenProps>;

export interface DesignAppLockProps {
  view: 'unlock' | 'setup';
}

export interface DesignModule {
  Shell: ComponentType<DesignShellProps>;
  AuthLayout: ComponentType<DesignAuthLayoutProps>;
  screens?: Partial<Record<DesignScreenId, DesignScreenComponent>>;
  Settings?: ComponentType;
  AppLock?: ComponentType<DesignAppLockProps>;
}

export interface LoadedDesign {
  id: string;
  manifest: DesignManifest;
  module: DesignModule;
}
