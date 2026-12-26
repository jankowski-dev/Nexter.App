import { Input } from '@/components/ui/input';

export function ProtectionInputCard({
  tone,
  title,
  value,
  onChange,
  onBlur,
  direction,
  hint,
}: {
  tone: 'sky' | 'rose';
  title: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  direction: 1 | -1;
  hint?: string;
}) {
  const styles =
    tone === 'sky'
      ? {
          card: 'border-sky-200 bg-sky-50/70',
          label: 'text-sky-800',
          button: 'border-sky-200 text-sky-800 hover:bg-sky-100',
          hint: 'text-sky-800/70',
        }
      : {
          card: 'border-red-200 bg-red-50/70',
          label: 'text-red-800',
          button: 'border-red-200 text-red-800 hover:bg-red-100',
          hint: 'text-red-800/70',
        };

  return (
    <div className={`rounded-xl border p-2.5 ${styles.card}`}>
      <div className="flex items-center justify-between gap-2">
        <div className={`text-[11px] font-semibold uppercase tracking-wide ${styles.label}`}>
          {title}
        </div>
        <span className={`text-[10px] ${styles.hint}`}>%</span>
      </div>
      <Input
        className="mt-1 h-8 text-xs"
        type="number"
        min={1}
        placeholder="не задан"
        aria-label={title}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      <div className="mt-1.5 flex flex-wrap gap-1">
        {[5, 10, 20, 50].map((pct) => (
          <button
            key={pct}
            type="button"
            className={`rounded-md border bg-white/60 px-1.5 py-0.5 text-[10px] font-medium ${styles.button}`}
            onClick={() => onChange(String(pct))}
          >
            {direction > 0 ? '+' : '−'}
            {pct}%
          </button>
        ))}
      </div>
      {hint ? <div className={`mt-1 text-[10px] ${styles.hint}`}>{hint}</div> : null}
    </div>
  );
}
