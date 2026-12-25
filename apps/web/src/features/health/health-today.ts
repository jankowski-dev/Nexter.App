import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { fetchHealthStatus } from './health-api';
import { todayIso } from './health-dates';
import { healthKeys } from './health-queries';

export function useHealthStatus() {
  return useQuery({
    queryKey: healthKeys.status,
    queryFn: fetchHealthStatus,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Owner-local calendar date from the server; browser date only while it loads or fails. */
export function useHealthToday(): string {
  const status = useHealthStatus();
  return status.data?.today ?? todayIso();
}

/**
 * Selected day for the nutrition/workouts views. If the owner-local date resolves
 * after mount and the user has not navigated away from the initial day, follow it.
 */
export function useHealthDaySelection(): [string, Dispatch<SetStateAction<string>>] {
  const today = useHealthToday();
  const [date, setDate] = useState(today);
  const lastToday = useRef(today);

  useEffect(() => {
    if (lastToday.current === today) return;
    const previousToday = lastToday.current;
    lastToday.current = today;
    setDate((current) => (current === previousToday ? today : current));
  }, [today]);

  return [date, setDate];
}
