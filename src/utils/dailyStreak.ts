import { safeStorage } from './storage';

/** Storage key for persisted daily play streak metadata. */
export const DAILY_STREAK_STORAGE_KEY = 'bb_daily_streak';

/** Minimal storage interface accepted by daily streak helpers. */
export type StreakStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Persisted consecutive daily play record. */
export interface DailyStreakState {
  /** Current consecutive days played (`0` before the first session). */
  currentStreak: number;
  /** Longest consecutive daily streak achieved on this device. */
  bestStreak: number;
  /** Local date key (`YYYY-MM-DD`) of the most recent recorded session, or `null`. */
  lastPlayedDate: string | null;
}

/** Result returned by `recordDailyPlay`. */
export interface DailyPlayResult {
  /** Updated streak record. */
  state: DailyStreakState;
  /** `true` when this call recorded the first session of a new calendar day. */
  isNewDay: boolean;
  /** `true` when the player earned the daily streak return bonus (day 2+ first game). */
  bonusAwarded: boolean;
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parseDateKeyUtcMs(dateKey: string): number | null {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

function getDayDifference(fromDateKey: string, toDateKey: string): number | null {
  const fromMs = parseDateKeyUtcMs(fromDateKey);
  const toMs = parseDateKeyUtcMs(toDateKey);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Creates an empty initial daily streak state.
 *
 * @returns Zeroed `DailyStreakState`.
 */
export const createEmptyDailyStreak = (): DailyStreakState => ({
  currentStreak: 0,
  bestStreak: 0,
  lastPlayedDate: null,
});

/**
 * Safely reads and validates the player's consecutive daily play streak from storage.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Validated `DailyStreakState`.
 */
export const readDailyStreak = (storage: StreakStorage = safeStorage): DailyStreakState => {
  try {
    const raw = storage.getItem(DAILY_STREAK_STORAGE_KEY);
    if (!raw) return createEmptyDailyStreak();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyDailyStreak();
    const record = parsed as Record<string, unknown>;

    const rawCurrent = Number(record.currentStreak);
    const rawBest = Number(record.bestStreak);
    const currentStreak = Number.isFinite(rawCurrent) ? Math.max(0, Math.floor(rawCurrent)) : 0;
    const bestStreak = Math.max(
      currentStreak,
      Number.isFinite(rawBest) ? Math.max(0, Math.floor(rawBest)) : 0,
    );
    const lastPlayedDate =
      typeof record.lastPlayedDate === 'string' && parseDateKeyUtcMs(record.lastPlayedDate) !== null
        ? record.lastPlayedDate
        : null;

    return { currentStreak, bestStreak, lastPlayedDate };
  } catch {
    return createEmptyDailyStreak();
  }
};

/**
 * Records a play session for `todayKey` (`YYYY-MM-DD`).
 *
 * - Idempotent when called multiple times on the same day.
 * - Increments `currentStreak` and awards the daily return bonus (`bonusAwarded: true`)
 *   when `todayKey` is the day immediately following `lastPlayedDate`.
 * - Resets `currentStreak` to `1` if two or more days were skipped while preserving `bestStreak`.
 *
 * @param todayKey - Active local date key (`YYYY-MM-DD`).
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Updated streak state and bonus flags.
 */
export const recordDailyPlay = (
  todayKey: string,
  storage: StreakStorage = safeStorage,
): DailyPlayResult => {
  const existing = readDailyStreak(storage);
  if (parseDateKeyUtcMs(todayKey) === null) {
    return { state: existing, isNewDay: false, bonusAwarded: false };
  }

  if (existing.lastPlayedDate === todayKey) {
    return { state: existing, isNewDay: false, bonusAwarded: false };
  }

  const diff = existing.lastPlayedDate ? getDayDifference(existing.lastPlayedDate, todayKey) : null;
  if (diff !== null && diff < 0) {
    // Device clock moved backwards; preserve streak without double-counting.
    return { state: existing, isNewDay: false, bonusAwarded: false };
  }

  const isConsecutive = diff === 1 && existing.currentStreak > 0;
  const currentStreak = isConsecutive ? existing.currentStreak + 1 : 1;
  const bestStreak = Math.max(existing.bestStreak, currentStreak);
  const nextState: DailyStreakState = {
    currentStreak,
    bestStreak,
    lastPlayedDate: todayKey,
  };

  try {
    storage.setItem(DAILY_STREAK_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore quota/security storage errors and return computed state.
  }

  return {
    state: nextState,
    isNewDay: true,
    bonusAwarded: isConsecutive && currentStreak >= 2,
  };
};
