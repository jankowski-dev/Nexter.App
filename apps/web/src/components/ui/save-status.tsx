import { useEffect, useState, type ReactNode } from 'react';
import { CheckIcon } from './icons';
import { cn } from '@/lib/utils';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Save state replaces the drawer's title icon: base icon at rest, spinner
 * while saving, check for two seconds after success, then the base icon again.
 */
export function TitleSaveIcon({ state, children }: { state: SaveState; children: ReactNode }) {
  const [showStatus, setShowStatus] = useState(state !== 'idle');

  useEffect(() => {
    if (state === 'saved') {
      setShowStatus(true);
      const timer = window.setTimeout(() => setShowStatus(false), 2000);
      return () => window.clearTimeout(timer);
    }
    if (state === 'saving' || state === 'error') {
      setShowStatus(true);
      return;
    }
    setShowStatus(false);
  }, [state]);

  return (
    <span className="relative inline-flex h-5 w-5 items-center justify-center">
      <span
        className={cn(
          'absolute inset-0 flex items-center justify-center transition-all duration-200',
          showStatus ? 'scale-75 opacity-0' : 'scale-100 opacity-100',
        )}
      >
        {children}
      </span>
      <span
        className={cn(
          'absolute inset-0 flex items-center justify-center transition-all duration-200',
          showStatus ? 'scale-100 opacity-100' : 'scale-75 opacity-0',
        )}
        aria-hidden={!showStatus}
      >
        {state === 'saving' ? (
          <span
            role="status"
            aria-label="Сохранение"
            className="inline-block h-4 w-4 animate-spin rounded-full border-[3px] border-zinc-400 border-t-transparent"
          />
        ) : state === 'saved' ? (
          <span role="status" aria-label="Сохранено" className="inline-flex text-emerald-600">
            <CheckIcon className="h-4 w-4" />
          </span>
        ) : state === 'error' ? (
          <span
            role="status"
            aria-label="Ошибка сохранения"
            className="text-sm font-bold text-red-700"
          >
            !
          </span>
        ) : null}
      </span>
    </span>
  );
}

/**
 * Compact autosave status for a drawer title: gray spinner while saving,
 * green check after a successful save, red error text on failure.
 */
export function SaveStatusIcon({ state, className }: { state: SaveState; className?: string }) {
  if (state === 'saving') {
    return (
      <span
        role="status"
        aria-label="Сохранение"
        className={cn(
          'inline-block h-4 w-4 animate-spin rounded-full border-[3px] border-zinc-400 border-t-transparent',
          className,
        )}
      />
    );
  }

  if (state === 'saved') {
    return (
      <span
        role="status"
        aria-label="Сохранено"
        className={cn('inline-flex text-emerald-600', className)}
      >
        <CheckIcon className="h-4 w-4" />
      </span>
    );
  }

  if (state === 'error') {
    return (
      <span role="status" className={cn('text-xs font-medium text-red-700', className)}>
        Ошибка сохранения
      </span>
    );
  }

  return null;
}
