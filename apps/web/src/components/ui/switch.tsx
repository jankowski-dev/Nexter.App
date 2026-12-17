export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  offTone = 'neutral',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  offTone?: 'neutral' | 'danger';
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`ui-switch relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked
          ? 'border-emerald-600 bg-emerald-600'
          : offTone === 'danger'
            ? 'border-rose-500 bg-rose-500'
            : 'border-zinc-300 bg-zinc-200'
      }`}
    >
      <span
        aria-hidden="true"
        className={`ui-switch-knob inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}
