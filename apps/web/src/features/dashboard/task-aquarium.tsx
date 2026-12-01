import type { CSSProperties } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { aquariumBand, type AquariumBand } from './dashboard-utils';

interface TaskAquariumProps {
  total: number;
  done: number;
  percent: number;
  className?: string;
}

interface BandPalette {
  water: string;
  deep: string;
  tint: string;
}

// Color bands keyed by the aquarium band computed from the completion percent.
// Empty keeps a transparent body with a faint rose tint rising from the bottom.
const BAND_PALETTE: Record<AquariumBand, BandPalette> = {
  empty: { water: 'transparent', deep: 'transparent', tint: 'rgba(253, 164, 175, 0.16)' },
  rose: { water: '#fda4af', deep: '#fb7185', tint: 'transparent' },
  sky: { water: '#7dd3fc', deep: '#38bdf8', tint: 'transparent' },
  teal: { water: '#5eead4', deep: '#2dd4bf', tint: 'transparent' },
  emerald: { water: '#34d399', deep: '#10b981', tint: 'transparent' },
};

// Two smooth wave periods so the horizontal loop is seamless at 50% of the width.
const WAVE_PATH =
  'M0,10 C12.5,4 37.5,4 50,10 C62.5,16 87.5,16 100,10 ' +
  'C112.5,4 137.5,4 150,10 C162.5,16 187.5,16 200,10 L200,20 L0,20 Z';

function bubbleStyle(left: string, size: number, delay: string): CSSProperties {
  return { left, width: size, height: size, animationDelay: delay };
}

export function TaskAquarium({ total, done, percent, className }: TaskAquariumProps) {
  const band = aquariumBand(percent);
  const palette = BAND_PALETTE[band];

  const waterStyle: CSSProperties = {
    height: `${percent}%`,
    background: `linear-gradient(to top, ${palette.deep}, ${palette.water})`,
  };

  const tintStyle: CSSProperties = {
    background: `linear-gradient(to top, ${palette.tint}, transparent 60%)`,
  };

  return (
    <Card
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label="Выполнение задач на сегодня"
      data-band={band}
      className={cn(
        'relative flex h-[210px] w-full items-center justify-center overflow-hidden p-0',
        className,
      )}
    >
      {/* Faint bottom tint; invisible on every band except the empty tank. */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-full" style={tintStyle} />

      {/* Rising water, anchored to the bottom. */}
      <div
        aria-hidden="true"
        className="aquarium-water absolute inset-x-0 bottom-0"
        style={waterStyle}
      >
        {percent > 0 && (
          <>
            <svg
              className="aquarium-wave"
              viewBox="0 0 200 20"
              preserveAspectRatio="none"
              focusable="false"
              aria-hidden="true"
            >
              <path d={WAVE_PATH} fill={palette.water} />
            </svg>
            <div className="absolute inset-0 overflow-hidden">
              <span className="aquarium-bubble" style={bubbleStyle('28%', 8, '0s')} />
              <span className="aquarium-bubble" style={bubbleStyle('54%', 10, '-2.4s')} />
              <span className="aquarium-bubble" style={bubbleStyle('72%', 6, '-4.2s')} />
            </div>
          </>
        )}
      </div>

      {/* Centered readout on a translucent pill so it stays legible on every band. */}
      <div className="relative z-10 flex flex-col items-center gap-0.5 rounded-2xl bg-white/70 px-5 py-3 text-center shadow-sm backdrop-blur-sm">
        <span className="font-mono text-3xl font-semibold tabular-nums text-zinc-900">
          {percent}%
        </span>
        <span className="text-sm font-medium text-zinc-600">
          {total === 0 ? 'Задач не было' : `Выполнено ${done} из ${total}`}
        </span>
      </div>
    </Card>
  );
}
