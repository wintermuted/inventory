import { useEffect, useMemo, useState } from 'react';

/** Returns the time of local midnight at the start of a date's day. */
function startOfDayTime(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
}

/**
 * Returns local midnight at the start of today, and a new date when the local
 * day changes while the page stays open.
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => startOfDayTime(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const now = new Date();
      setToday(startOfDayTime(now));
      clearTimeout(timer);
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1
      );
      timer = setTimeout(update, nextMidnight.getTime() - now.getTime());
    };
    update();
    // Timers don't run while the computer sleeps, so check again when the
    // page comes back into view.
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return useMemo(() => new Date(today), [today]);
}
