import { useEffect, useState } from 'react';

function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function parseLocalDateKey(dateStr?: string | null): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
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
