import { useEffect, type RefObject } from 'react';

function measureLineHeight(scroller: HTMLElement): number {
  const style = window.getComputedStyle(scroller);
  const lineHeight = Number.parseFloat(style.lineHeight);
  if (Number.isFinite(lineHeight) && lineHeight > 0) return lineHeight;
  const fontSize = Number.parseFloat(style.fontSize);
  return (Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 16) * 1.5;
}

function scrollLimit(scroller: HTMLElement, lineHeight: number): number {
  const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  if (max === 0) return 0;
  return Math.floor(max / lineHeight) * lineHeight;
}

function snap(value: number, lineHeight: number): number {
  return Math.round(value / lineHeight) * lineHeight;
}

/**
 * Keeps a text scroller on whole-line boundaries so a wheel, trackpad or
 * scrollbar drag never leaves a half-visible line at the top or bottom.
 * The scroller should have bottom padding of at least one line height.
 */
export function useLineSnapScroll<T extends HTMLElement>(
  ref: RefObject<T | null>,
  enabled = true,
): void {
  useEffect(() => {
    const current = ref.current;
    if (!current || !enabled) return;
    const scroller: T = current;

    let accumulated = 0;
    let wheelTimer: number | undefined;
    let settleTimer: number | undefined;

    function flushWheel(): void {
      if (!accumulated) return;
      const lineHeight = measureLineHeight(scroller);
      const direction = accumulated > 0 ? 1 : -1;
      const steps = Math.max(1, Math.round(Math.abs(accumulated) / lineHeight));
      accumulated = 0;
      const limit = scrollLimit(scroller, lineHeight);
      const next = Math.max(
        0,
        Math.min(limit, snap(scroller.scrollTop, lineHeight) + direction * steps * lineHeight),
      );
      if (next !== scroller.scrollTop) scroller.scrollTop = next;
    }

    function onWheel(event: WheelEvent): void {
      if (event.ctrlKey || event.metaKey) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      const lineHeight = measureLineHeight(scroller);
      const delta =
        event.deltaMode === 1
          ? event.deltaY * lineHeight
          : event.deltaMode === 2
            ? event.deltaY * scroller.clientHeight
            : event.deltaY;

      accumulated += delta;
      event.preventDefault();
      if (wheelTimer) window.clearTimeout(wheelTimer);
      if (Math.abs(accumulated) >= lineHeight) {
        flushWheel();
      } else {
        wheelTimer = window.setTimeout(flushWheel, 120);
      }
    }

    function onScroll(): void {
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        const lineHeight = measureLineHeight(scroller);
        const limit = scrollLimit(scroller, lineHeight);
        const next = Math.max(0, Math.min(limit, snap(scroller.scrollTop, lineHeight)));
        if (Math.abs(next - scroller.scrollTop) > 0.5) {
          scroller.scrollTop = next;
        }
      }, 140);
    }

    scroller.addEventListener('wheel', onWheel, { passive: false });
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (wheelTimer) window.clearTimeout(wheelTimer);
      if (settleTimer) window.clearTimeout(settleTimer);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [enabled, ref]);
}
