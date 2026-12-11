import { formatPct } from '@/lib/format';

/**
 * Centered loss/profit scale for an active order. The center tick is 0%;
 * losses fill left in red, profits fill right in blue, and profits above
 * 100% cap the bar at the right edge and turn it violet.
 */
export function OrderReturnBar({ value }: { value: number | null }) {
  const fillWidth = value === null ? 0 : Math.min(50, Math.abs(value) / 2);
  const barTone =
    value === null
      ? 'bg-zinc-300'
      : value < 0
        ? 'bg-[#e11d48]'
        : value > 100
          ? 'bg-violet-500'
          : 'bg-sky-600';
  const valueTone = value === null ? 'text-zinc-500' : value < 0 ? 'text-rose-600' : 'text-sky-600';
  const dividerTone = value === null ? 'bg-zinc-500' : value < 0 ? 'bg-[#e11d48]' : 'bg-sky-600';
  const fillStyle =
    value !== null && value !== 0
      ? value > 0
        ? { left: '50%', width: `${fillWidth}%` }
        : { right: '50%', width: `${fillWidth}%` }
      : undefined;

  return (
    <div className="relative w-[180px] shrink-0" data-testid="order-return-bar">
      <div className="relative h-3 w-full rounded-full border border-zinc-300 bg-zinc-100">
        {fillStyle ? (
          <span
            className={`absolute top-0 h-full ${
              value !== null && value > 0 ? 'rounded-r-full' : 'rounded-l-full'
            } ${barTone}`}
            style={fillStyle}
          />
        ) : null}
        <span
          aria-hidden
          className={`absolute -top-1 -bottom-1 left-1/2 z-10 w-px -translate-x-1/2 ${dividerTone}`}
        />
      </div>
      <div
        className={`absolute left-0 right-0 top-full mt-0.5 text-center font-mono text-[10px] font-semibold ${valueTone}`}
      >
        {value !== null ? formatPct(value.toFixed(2)) : '—'}
      </div>
    </div>
  );
}
