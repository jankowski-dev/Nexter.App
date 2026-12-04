import { CheckIcon } from './icons';
import { cn } from '@/lib/utils';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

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
