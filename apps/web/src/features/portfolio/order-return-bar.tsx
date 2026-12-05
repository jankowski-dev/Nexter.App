import { formatPct } from '@/lib/format';

/**
 * Centered loss/profit scale for an active order. The center tick is 0%;
 * losses fill left in red, profits fill right in green, and profits above
 * 100% cap the bar at the right edge and turn it violet.
 */
export function OrderReturnBar({ value }: { value: number | null }) {
  const fillWidth = value === null ? 0 : Math.min(50, Math.abs(value) / 2);
  const barTone =
    value === null
      ? 'bg-zinc-300'
      : value < 0
        ? 'bg-red-500'
        : value > 100
          ? 'bg-violet-500'
          : 'bg-emerald-500';
  const valueTone =
    value === null ? 'text-zinc-500' : value < 0 ? 'text-red-600' : 'text-emerald-700';
  const fillStyle =
    value !== null && value !== 0
      ? value > 0
        ? { left: '50%', width: `${fillWidth}%` }
        : { right: '50%', width: `${fillWidth}%` }
      : undefined;

  return (
    <div className="w-[180px] shrink-0" data-testid="order-return-bar">
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-zinc-100">
        {fillStyle ? (
          <span className={`absolute top-0 h-full ${barTone}`} style={fillStyle} />
        ) : null}
        <span
          aria-hidden
          className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-zinc-400"
        />
      </div>
      <div className={`mt-1 text-center font-mono text-[10px] font-semibold ${valueTone}`}>
        {value !== null ? formatPct(value.toFixed(2)) : '—'}
      </div>
    </div>
  );
}
