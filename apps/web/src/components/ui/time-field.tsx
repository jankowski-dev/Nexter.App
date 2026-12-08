import { ClockIcon } from '@/components/ui/icons';
import { Select } from '@/components/ui/select';
import { useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import { useEffect, useRef, useState } from 'react';

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
export const TASK_TIME_MINUTES = Array.from({ length: 6 }, (_, index) =>
  String(index * 10).padStart(2, '0'),
);
const presets = [
  { value: '09:00', label: '09:00' },
  { value: '12:00', label: '12:00' },
  { value: '18:00', label: '18:00' },
];

function splitTime(value: string): { hour: string; minute: string } {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return { hour: '', minute: '' };
  return { hour: match[1] as string, minute: match[2] as string };
}

export function TimeField({
  value,
  onChange,
  disabled = false,
  ariaLabel = 'Время',
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const { hour, minute } = splitTime(value);
  const studio = useStudioDesign();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  function update(nextHour: string, nextMinute: string) {
    if (!nextHour && !nextMinute) {
      onChange('');
      return;
    }
    onChange(`${nextHour || '00'}:${nextMinute || '00'}`);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${ariaLabel}: ${value || 'не задано'}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'flex h-9 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 text-xs text-zinc-700 transition hover:border-zinc-300 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400',
          open && 'border-emerald-400 ring-4 ring-emerald-500/10',
        )}
      >
        <ClockIcon className="h-3.5 w-3.5 text-zinc-400" />
        <span className={cn('font-medium tabular-nums', !value && 'text-zinc-400')}>
          {value || 'Время'}
        </span>
        <span className="text-[9px] leading-none text-zinc-400">▾</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Выбор времени"
          className="absolute left-0 top-full z-50 mt-2 w-[244px] rounded-xl border border-zinc-200 bg-white p-2 shadow-xl"
        >
          <div className="px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
            Время
          </div>
          <div className="flex items-center gap-1">
            <Select
              aria-label={`${ariaLabel}: часы`}
              className="h-9 w-[78px]"
              value={hour}
              onChange={(event) => update(event.target.value, minute)}
            >
              <option value="">--</option>
              {hours.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
            <span className="shrink-0 text-zinc-400">:</span>
            <Select
              aria-label={`${ariaLabel}: минуты`}
              className="h-9 w-[78px]"
              value={minute}
              onChange={(event) => update(hour, event.target.value)}
            >
              <option value="">--</option>
              {TASK_TIME_MINUTES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>
          <div className="mt-2 flex items-center gap-1">
            {presets.map((preset) => (
              <button
                key={preset.value}
                type="button"
                className={cn(
                  'h-7 flex-1 border px-1 text-[11px] transition-colors',
                  studio && 'rounded-full',
                  !studio && 'rounded-md',
                  value === preset.value
                    ? studio
                      ? 'border-[#ddd3ff] bg-[#f1edff] text-[#5b21b6]'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : studio
                      ? 'border-transparent bg-[#f6f4fb] text-[#8a8a93] hover:text-[#2f3440]'
                      : 'border-zinc-200 text-zinc-500 hover:border-zinc-300 hover:text-zinc-800',
                )}
                onClick={() => {
                  onChange(preset.value);
                  setOpen(false);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          {value ? (
            <button
              type="button"
              className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-xs text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-800"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              Без времени
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
