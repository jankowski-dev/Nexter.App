import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tracks whether the user is actively typing in any field inside a container.
 * `onInput` starts the activity window; after `delayMs` without input it ends,
 * so the logo can freeze in its current pose.
 */
export function useInputActivity(delayMs = 650) {
  const [typing, setTyping] = useState(false);
  const timer = useRef<number | null>(null);

  const onInput = useCallback(() => {
    setTyping(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setTyping(false);
      timer.current = null;
    }, delayMs);
  }, [delayMs]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return { typing, onInput };
}
