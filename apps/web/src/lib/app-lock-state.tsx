import { apiPost } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createLockPin, verifyLockPin, type StoredLockPin } from './app-lock-crypto';
import { readIdleLockMinutes, subscribeUiPreference } from './ui-preferences';

const PIN_KEY = 'nexter-lock-pin-v1';
const LOCKED_KEY = 'nexter-app-locked-v1';
const LAST_ACTIVITY_KEY = 'nexter-last-activity-v1';

export interface AppLockContextValue {
  locked: boolean;
  hasPin: boolean;
  setupOpen: boolean;
  lock: () => void;
  openSetup: () => void;
  closeSetup: () => void;
  removePin: () => void;
  resetPin: () => void;
  clearLocked: () => void;
  verifyPin: (pin: string) => Promise<boolean>;
  savePin: (pin: string) => Promise<void>;
  resetPinAndLogout: () => Promise<void>;
}

const noop = () => undefined;
const noopAsync = async () => undefined;

const AppLockContext = createContext<AppLockContextValue>({
  locked: false,
  hasPin: false,
  setupOpen: false,
  lock: noop,
  openSetup: noop,
  closeSetup: noop,
  removePin: noop,
  resetPin: noop,
  clearLocked: noop,
  verifyPin: async () => false,
  savePin: noopAsync,
  resetPinAndLogout: noopAsync,
});

function readStoredPin(): StoredLockPin | null {
  try {
    const raw = localStorage.getItem(PIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLockPin>;
    if (
      typeof parsed.salt !== 'string' ||
      typeof parsed.hash !== 'string' ||
      typeof parsed.iterations !== 'number'
    ) {
      return null;
    }

    return { salt: parsed.salt, hash: parsed.hash, iterations: parsed.iterations };
  } catch {
    return null;
  }
}

function readLocked(): boolean {
  try {
    return localStorage.getItem(LOCKED_KEY) === '1';
  } catch {
    return false;
  }
}

function readLastActivity(): number {
  try {
    const value = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    return Number.isFinite(value) && value > 0 ? value : Date.now();
  } catch {
    return Date.now();
  }
}

function writeLastActivity(value: number): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(value));
  } catch {
    // Storage may be unavailable; the current tab still tracks activity.
  }
}

function writeLocked(value: boolean): void {
  try {
    if (value) localStorage.setItem(LOCKED_KEY, '1');
    else localStorage.removeItem(LOCKED_KEY);
  } catch {
    // Storage may be unavailable; the in-memory state still works.
  }
}

export function LockProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [locked, setLocked] = useState(readLocked);
  const [hasPin, setHasPin] = useState(() => Boolean(readStoredPin()));
  const [setupOpen, setSetupOpen] = useState(false);
  const [idleMinutes, setIdleMinutes] = useState(readIdleLockMinutes);

  useEffect(() => {
    return subscribeUiPreference('nexter-idle-lock-minutes', () =>
      setIdleMinutes(readIdleLockMinutes()),
    );
  }, []);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === LOCKED_KEY) setLocked(event.newValue === '1');
      if (event.key === PIN_KEY) setHasPin(Boolean(readStoredPin()));
    }

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const lock = useCallback(() => {
    if (!readStoredPin()) {
      setSetupOpen(true);
      return;
    }
    writeLocked(true);
    setLocked(true);
  }, []);

  useEffect(() => {
    if (!hasPin || locked || setupOpen || idleMinutes <= 0) return;

    let lastActivity = readLastActivity();
    let lastPersistedAt = 0;
    const markActive = () => {
      const now = Date.now();
      lastActivity = now;
      if (now - lastPersistedAt >= 1000) {
        lastPersistedAt = now;
        writeLastActivity(now);
      }
    };
    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'wheel',
      'focus',
    ];
    for (const event of events) {
      window.addEventListener(event, markActive, { passive: true });
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') markActive();
    };
    document.addEventListener('visibilitychange', onVisibility);

    function onActivityStorage(event: StorageEvent) {
      if (event.key !== LAST_ACTIVITY_KEY) return;
      const value = Number(event.newValue);
      if (Number.isFinite(value) && value > 0) lastActivity = Math.max(lastActivity, value);
    }
    window.addEventListener('storage', onActivityStorage);

    const timer = window.setInterval(() => {
      const shared = readLastActivity();
      if (shared > lastActivity) lastActivity = shared;
      if (Date.now() - lastActivity >= idleMinutes * 60_000) lock();
    }, 15_000);

    return () => {
      for (const event of events) {
        window.removeEventListener(event, markActive);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onActivityStorage);
      window.clearInterval(timer);
    };
  }, [hasPin, idleMinutes, lock, locked, setupOpen]);

  const verifyPin = useCallback(async (pin: string) => {
    const stored = readStoredPin();
    if (!stored) return false;
    const valid = await verifyLockPin(pin, stored);
    if (valid) writeLastActivity(Date.now());
    return valid;
  }, []);

  const savePin = useCallback(async (pin: string) => {
    const stored = await createLockPin(pin);
    localStorage.setItem(PIN_KEY, JSON.stringify(stored));
    setHasPin(true);
    setSetupOpen(false);
    writeLocked(true);
    setLocked(true);
  }, []);

  const resetPin = useCallback(() => {
    try {
      localStorage.removeItem(PIN_KEY);
    } catch {
      // Ignore storage failures.
    }
    setHasPin(false);
  }, []);

  const removePin = useCallback(() => {
    resetPin();
    writeLocked(false);
    setLocked(false);
  }, [resetPin]);

  const clearLocked = useCallback(() => {
    writeLocked(false);
    setLocked(false);
  }, []);

  const openSetup = useCallback(() => setSetupOpen(true), []);
  const closeSetup = useCallback(() => setSetupOpen(false), []);

  const resetPinAndLogout = useCallback(async () => {
    resetPin();
    try {
      await apiPost('/api/v1/auth/logout', {});
    } catch {
      // A failed logout request must not trap the user behind the lock screen.
    } finally {
      queryClient.clear();
      writeLocked(false);
      setLocked(false);
      await navigate({ to: '/login' });
    }
  }, [navigate, queryClient, resetPin]);

  const value = useMemo<AppLockContextValue>(
    () => ({
      locked,
      hasPin,
      setupOpen,
      lock,
      openSetup,
      closeSetup,
      removePin,
      resetPin,
      clearLocked,
      verifyPin,
      savePin,
      resetPinAndLogout,
    }),
    [
      clearLocked,
      closeSetup,
      hasPin,
      lock,
      locked,
      openSetup,
      removePin,
      resetPin,
      resetPinAndLogout,
      savePin,
      setupOpen,
      verifyPin,
    ],
  );

  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}

export function useAppLock(): AppLockContextValue {
  return useContext(AppLockContext);
}
