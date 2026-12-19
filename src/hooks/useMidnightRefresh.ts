import { useCallback, useEffect, useState } from 'react';
import { getLocalDateKey } from '../utils/dailyQuest';
import { getWeekKey } from '../utils/weeklyChallenge';

/**
 * Reactive local date/week keys returned by `useMidnightRefresh`.
 */
export interface MidnightDateKeys {
  /** Current local calendar date key (`YYYY-MM-DD`). */
  todayKey: string;
  /** Current local Monday week key (`YYYY-MM-DD`). */
  weekKey: string;
  /** Imperatively re-checks the system clock and refreshes keys if changed. */
  refreshDateKeys: () => void;
}

const MIDNIGHT_BUFFER_MS = 1_000;

function getMsUntilNextLocalMidnight(now = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(MIDNIGHT_BUFFER_MS, nextMidnight.getTime() - now.getTime() + MIDNIGHT_BUFFER_MS);
}

/**
 * Tracks the active local calendar day (`todayKey`) and week (`weekKey`) and
 * refreshes them automatically on midnight rollover, tab visibility return,
 * and window focus — keeping daily quests and weekly challenges accurate when
 * a PWA or Capacitor app remains open overnight.
 *
 * @returns `{ todayKey, weekKey, refreshDateKeys }`.
 */
export function useMidnightRefresh(): MidnightDateKeys {
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());
  const [weekKey, setWeekKey] = useState<string>(() => getWeekKey());

  const refreshDateKeys = useCallback(() => {
    const now = new Date();
    const nextToday = getLocalDateKey(now);
    const nextWeek = getWeekKey(now);
    setTodayKey((prev) => (prev === nextToday ? prev : nextToday));
    setWeekKey((prev) => (prev === nextWeek ? prev : nextWeek));
  }, []);

  useEffect(() => {
    let midnightTimeout: ReturnType<typeof setTimeout> | null = null;

    const scheduleMidnightCheck = () => {
      if (midnightTimeout !== null) {
        clearTimeout(midnightTimeout);
      }
      midnightTimeout = setTimeout(() => {
        refreshDateKeys();
        scheduleMidnightCheck();
      }, getMsUntilNextLocalMidnight());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshDateKeys();
        scheduleMidnightCheck();
      }
    };

    const handleFocus = () => {
      refreshDateKeys();
    };

    scheduleMidnightCheck();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      if (midnightTimeout !== null) {
        clearTimeout(midnightTimeout);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [refreshDateKeys]);

  return { todayKey, weekKey, refreshDateKeys };
}
