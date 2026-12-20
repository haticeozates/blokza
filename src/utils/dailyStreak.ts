import { safeStorage } from './storage';

/** Storage key for persisted daily play streak metadata. */
export const DAILY_STREAK_STORAGE_KEY = 'bb_daily_streak';

/** Maximum number of recent played calendar dates retained in `recentDates`. */
export const MAX_RECENT_STREAK_DATES = 14;

/** Minimal storage interface accepted by daily streak helpers. */
export type StreakStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Persisted consecutive daily play record with weekly Streak Freeze support. */
export interface DailyStreakState {
  /** Current consecutive days played (`0` before the first session). */
  currentStreak: number;
  /** Longest consecutive daily streak achieved on this device. */
  bestStreak: number;
  /** Local date key (`YYYY-MM-DD`) of the most recent recorded session, or `null`. */
  lastPlayedDate: string | null;
  /** Monday-anchored week key (`YYYY-MM-DD`) when the automatic weekly Streak Freeze was last used, or `null`. */
  lastFreezeWeekKey?: string | null;
  /** Up to the last 14 sorted, deduplicated local `YYYY-MM-DD` dates played. */
  recentDates?: string[];
}

/** Fully normalized daily streak record always returned by `dailyStreak` helpers. */
export type NormalizedDailyStreakState = Required<DailyStreakState>;

/** Result returned by `recordDailyPlay`. */
export interface DailyPlayResult {
  /** Updated streak record. */
  state: NormalizedDailyStreakState;
  /** `true` when this call recorded the first session of a new calendar day. */
  isNewDay: boolean;
  /** `true` when the player earned the daily streak return bonus (day 2+ first game). */
  bonusAwarded: boolean;
  /** `true` when the automatic weekly Streak Freeze saved a 1-day-missed streak (`diff === 2`). */
  freezeSavedStreak: boolean;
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

function getWeekKeyFromDateKey(dateKey: string): string | null {
  const utcMs = parseDateKeyUtcMs(dateKey);
  if (utcMs === null) return null;
  const date = new Date(utcMs);
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(utcMs + diffToMonday * MS_PER_DAY);
  const year = monday.getUTCFullYear();
  const month = `${monday.getUTCMonth() + 1}`.padStart(2, '0');
  const dayOfMonth = `${monday.getUTCDate()}`.padStart(2, '0');
  return `${year}-${month}-${dayOfMonth}`;
}

function normalizeRecentDates(rawDates: unknown, fallbackDate: string | null): string[] {
  const validSet = new Set<string>();
  if (Array.isArray(rawDates)) {
    for (const item of rawDates) {
      if (typeof item === 'string' && parseDateKeyUtcMs(item) !== null) {
        validSet.add(item);
      }
    }
  }
  if (fallbackDate && parseDateKeyUtcMs(fallbackDate) !== null) {
    validSet.add(fallbackDate);
  }
  return Array.from(validSet).sort().slice(-MAX_RECENT_STREAK_DATES);
}

/**
 * Creates an empty initial daily streak state.
 *
 * @returns Zeroed `DailyStreakState`.
 */
export const createEmptyDailyStreak = (): NormalizedDailyStreakState => ({
  currentStreak: 0,
  bestStreak: 0,
  lastPlayedDate: null,
  lastFreezeWeekKey: null,
  recentDates: [],
});

/**
 * Checks whether the player's automatic weekly Streak Freeze (1 per Monday-anchored
 * week) is available for `todayKey`.
 *
 * @param state - Current daily streak state.
 * @param todayKey - Active local date key (`YYYY-MM-DD`).
 * @returns `true` if the weekly freeze has not yet been consumed this week.
 */
export const isStreakFreezeReady = (state: DailyStreakState, todayKey: string): boolean => {
  const currentWeekKey = getWeekKeyFromDateKey(todayKey);
  if (currentWeekKey === null) return false;
  return state.lastFreezeWeekKey !== currentWeekKey;
};

/**
 * Safely reads and validates the player's consecutive daily play streak from storage.
 * Backwards-compatible with older stored payloads lacking `lastFreezeWeekKey` or `recentDates`.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Validated `DailyStreakState`.
 */
export const readDailyStreak = (
  storage: StreakStorage = safeStorage,
): NormalizedDailyStreakState => {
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
    const lastFreezeWeekKey =
      typeof record.lastFreezeWeekKey === 'string' &&
      parseDateKeyUtcMs(record.lastFreezeWeekKey) !== null
        ? record.lastFreezeWeekKey
        : null;
    const recentDates = normalizeRecentDates(record.recentDates, lastPlayedDate);

    return { currentStreak, bestStreak, lastPlayedDate, lastFreezeWeekKey, recentDates };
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
 * - Automatically applies the weekly Streak Freeze (`freezeSavedStreak: true`) when
 *   exactly 1 day was missed (`diff === 2`) and the Monday-anchored weekly freeze is ready.
 * - Resets `currentStreak` to `1` otherwise while preserving `bestStreak`.
 *
 * @param todayKey - Active local date key (`YYYY-MM-DD`).
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Updated streak state and bonus/freeze flags.
 */
export const recordDailyPlay = (
  todayKey: string,
  storage: StreakStorage = safeStorage,
): DailyPlayResult => {
  const existing = readDailyStreak(storage);
  if (parseDateKeyUtcMs(todayKey) === null) {
    return { state: existing, isNewDay: false, bonusAwarded: false, freezeSavedStreak: false };
  }

  if (existing.lastPlayedDate === todayKey) {
    return { state: existing, isNewDay: false, bonusAwarded: false, freezeSavedStreak: false };
  }

  const diff = existing.lastPlayedDate ? getDayDifference(existing.lastPlayedDate, todayKey) : null;
  if (diff !== null && diff < 0) {
    // Device clock moved backwards; preserve streak without double-counting.
    return { state: existing, isNewDay: false, bonusAwarded: false, freezeSavedStreak: false };
  }

  const isConsecutive = diff === 1 && existing.currentStreak > 0;
  const canApplyFreeze =
    diff === 2 && existing.currentStreak > 0 && isStreakFreezeReady(existing, todayKey);
  const currentStreak = isConsecutive || canApplyFreeze ? existing.currentStreak + 1 : 1;
  const bestStreak = Math.max(existing.bestStreak, currentStreak);
  const lastFreezeWeekKey = canApplyFreeze
    ? getWeekKeyFromDateKey(todayKey)
    : existing.lastFreezeWeekKey;
  const recentDates = normalizeRecentDates([...existing.recentDates, todayKey], todayKey);

  const nextState: NormalizedDailyStreakState = {
    currentStreak,
    bestStreak,
    lastPlayedDate: todayKey,
    lastFreezeWeekKey,
    recentDates,
  };

  try {
    storage.setItem(DAILY_STREAK_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Ignore quota/security storage errors and return computed state.
  }

  return {
    state: nextState,
    isNewDay: true,
    bonusAwarded: (isConsecutive || canApplyFreeze) && currentStreak >= 2,
    freezeSavedStreak: canApplyFreeze,
  };
};
