import { cn } from '@/lib/utils';
import { useEffect, useRef } from 'react';
import { createMorphLogo, type MorphLogoController } from './nexter-logo-engine';

export type NexterLogoState = 'idle' | 'ok' | 'error';

export function NexterLogo({
  refreshing = false,
  typing = false,
  className,
}: {
  lit?: number;
  state?: NexterLogoState;
  refreshing?: boolean;
  typing?: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<MorphLogoController | null>(null);

  useEffect(() => {
    if (!containerRef.current || !canvasRef.current) return;
    const engine = createMorphLogo(containerRef.current, canvasRef.current);
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const active = refreshing || typing;
  const prevActive = useRef(false);
  const prevTyping = useRef(false);

  useEffect(() => {
    const freezeOnStop = prevActive.current && !active && prevTyping.current && !typing;
    engineRef.current?.setActive(active, freezeOnStop);
    prevActive.current = active;
    prevTyping.current = typing;
  }, [active, typing]);

  return (
    <span
      ref={containerRef}
      className={cn('nexter-logo-morph shrink-0', className)}
      role="img"
      aria-label={
        refreshing ? 'Nexter — синхронизация данных' : typing ? 'Nexter — ввод данных' : 'Nexter'
      }
    >
      <canvas ref={canvasRef} aria-hidden="true" />
    </span>
  );
}
