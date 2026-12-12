import { useEffect, useState } from 'react';

function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function getDynamicYearOptions(baseYear?: number): number[] {
  const startYear = 2024;
  const maxYear = Math.max(2028, (baseYear ?? new Date().getFullYear()) + 1);
  const years: number[] = [];
  for (let yr = startYear; yr <= maxYear; yr += 1) {
    years.push(yr);
  }
  return years;
}

export function useRealtimeNow(): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncIfDateChanged = () => {
      const next = new Date();
      setNow((prev) => (getDateKey(prev) === getDateKey(next) ? prev : next));
    };

    const intervalId = window.setInterval(syncIfDateChanged, 30_000);
    const handleVisibility = () => {
      if (!document.hidden) syncIfDateChanged();
    };

    window.addEventListener('focus', syncIfDateChanged);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncIfDateChanged);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return now;
}
