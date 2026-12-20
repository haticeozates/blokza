import { safeStorage } from './storage';

/** Storage key for persisted lifetime player statistics. */
export const PLAYER_STATS_STORAGE_KEY = 'bb_player_stats_v1';

/** Minimal storage interface accepted by player statistics helpers. */
export type StatsStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Cumulative lifetime gameplay statistics displayed in the Stats tab. */
export interface PlayerLifetimeStats {
  /** Total completed games played. */
  gamesPlayed: number;
  /** Total rows and columns cleared across all runs. */
  totalLinesCleared: number;
  /** Highest consecutive combo multiplier ever reached. */
  bestCombo: number;
  /** Number of times the player achieved a complete empty-board All-Clear. */
  allClears: number;
  /** Cumulative score accumulated across completed runs. */
  totalScore: number;
}

/** Run-end summary passed to `recordRunStats`. */
export interface CompletedRunStats {
  /** Final score achieved in the finished run. */
  score: number;
  /** Optional additional lines cleared if not already tracked live via `recordLineStats`. */
  linesCleared?: number;
  /** Optional best combo multiplier reached during the run. */
  bestCombo?: number;
  /** Optional additional all-clears achieved during the run. */
  allClears?: number;
}

const toNonNegativeInt = (value: unknown): number => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
};

/**
 * Creates a zeroed `PlayerLifetimeStats` object.
 *
 * @returns Empty lifetime stats record.
 */
export const createEmptyPlayerStats = (): PlayerLifetimeStats => ({
  gamesPlayed: 0,
  totalLinesCleared: 0,
  bestCombo: 0,
  allClears: 0,
  totalScore: 0,
});

/**
 * Safely reads and validates lifetime player statistics from storage.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Validated `PlayerLifetimeStats`.
 */
export const readPlayerStats = (storage: StatsStorage = safeStorage): PlayerLifetimeStats => {
  try {
    const raw = storage.getItem(PLAYER_STATS_STORAGE_KEY);
    if (!raw) return createEmptyPlayerStats();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyPlayerStats();
    const record = parsed as Record<string, unknown>;

    return {
      gamesPlayed: toNonNegativeInt(record.gamesPlayed),
      totalLinesCleared: toNonNegativeInt(record.totalLinesCleared),
      bestCombo: toNonNegativeInt(record.bestCombo),
      allClears: toNonNegativeInt(record.allClears),
      totalScore: toNonNegativeInt(record.totalScore),
    };
  } catch {
    return createEmptyPlayerStats();
  }
};

function persistPlayerStats(stats: PlayerLifetimeStats, storage: StatsStorage): void {
  try {
    storage.setItem(PLAYER_STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota/security errors.
  }
}

/**
 * Records live line-clear, combo, and All-Clear milestones during active gameplay.
 *
 * @param linesCleared - Number of lines cleared in the move.
 * @param comboStreak - Current active combo multiplier.
 * @param isAllClear - Whether the move completely emptied the 8×8 board.
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Updated `PlayerLifetimeStats`.
 */
export const recordLineStats = (
  linesCleared: number,
  comboStreak: number,
  isAllClear: boolean,
  storage: StatsStorage = safeStorage,
): PlayerLifetimeStats => {
  const current = readPlayerStats(storage);
  const safeLines = toNonNegativeInt(linesCleared);
  const safeCombo = toNonNegativeInt(comboStreak);

  const next: PlayerLifetimeStats = {
    ...current,
    totalLinesCleared: current.totalLinesCleared + safeLines,
    bestCombo: Math.max(current.bestCombo, safeCombo),
    allClears: current.allClears + (isAllClear ? 1 : 0),
  };

  persistPlayerStats(next, storage);
  return next;
};

/**
 * Records a completed game run into lifetime statistics.
 *
 * @param run - Summary metrics from the finished run.
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Updated `PlayerLifetimeStats`.
 */
export const recordRunStats = (
  run: CompletedRunStats,
  storage: StatsStorage = safeStorage,
): PlayerLifetimeStats => {
  const current = readPlayerStats(storage);
  const safeScore = toNonNegativeInt(run.score);
  const safeLines = toNonNegativeInt(run.linesCleared ?? 0);
  const safeCombo = toNonNegativeInt(run.bestCombo ?? 0);
  const safeAllClears = toNonNegativeInt(run.allClears ?? 0);

  const next: PlayerLifetimeStats = {
    gamesPlayed: current.gamesPlayed + 1,
    totalLinesCleared: current.totalLinesCleared + safeLines,
    bestCombo: Math.max(current.bestCombo, safeCombo),
    allClears: current.allClears + safeAllClears,
    totalScore: current.totalScore + safeScore,
  };

  persistPlayerStats(next, storage);
  return next;
};
