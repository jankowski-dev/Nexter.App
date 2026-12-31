import { useSignalPreferences } from '@/lib/ui-preferences';
import { useEffect, useState } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function readMediaReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Feather respects both the OS reduced-motion preference and the Signal
 * `motion=reduce` preference (used to keep the live logo and CSS animations
 * static on auth screens and the lock overlay).
 */
export function useFeatherReducedMotion(): boolean {
  const preferences = useSignalPreferences();
  const [mediaReduced, setMediaReduced] = useState(readMediaReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = () => setMediaReduced(media.matches);
    setMediaReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return mediaReduced || preferences.motion === 'reduce';
}
