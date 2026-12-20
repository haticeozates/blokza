import { GRID_SIZE, type Grid, type Shape } from './gameLogic';
import { MAX_LEADERBOARD_SCORE } from './scoreSafety';
import { safeStorage } from './storage';

/** Storage key for an in-progress resumable game session. */
export const SAVED_GAME_STORAGE_KEY = 'bb_saved_game_v1';

/** Supported resumable game modes. */
export type GameMode = 'classic' | 'daily';

/** Minimal storage interface accepted by saved-game persistence helpers. */
export type SavedGameStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Serializable snapshot of an active, in-progress Blokza run. */
export interface SavedGameState {
  /** Active mode (`'classic'` or `'daily'`). */
  mode: GameMode;
  /** Local date key (`YYYY-MM-DD`) when `mode === 'daily'`. */
  dateKey?: string;
  /** Deterministic PRNG seed active for this run. */
  seed: number;
  /** Current 8×8 board cells. */
  grid: Grid;
  /** Current 3 tray piece slots (`null` for used slots). */
  shapes: (Shape | null)[];
  /** Current run score. */
  score: number;
  /** Active consecutive line-clear combo streak. */
  comboStreak: number;
  /** Whether the player already consumed their free revive in this run. */
  hasRevived: boolean;
  /** Remaining smart hints in this run. */
  hintsLeft: number;
  /** Epoch millisecond timestamp of the last save. */
  updatedAt: number;
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_COLOR_LENGTH = 64;
const MAX_SHAPE_DIM = 5;

function isValidCell(cell: unknown): cell is string | null {
  return (
    cell === null ||
    (typeof cell === 'string' && cell.trim().length > 0 && cell.length <= MAX_COLOR_LENGTH)
  );
}

function isValidGrid(value: unknown): value is Grid {
  if (!Array.isArray(value) || value.length !== GRID_SIZE) return false;
  return value.every(
    (row) => Array.isArray(row) && row.length === GRID_SIZE && row.every(isValidCell),
  );
}

function isValidShape(value: unknown): value is Shape {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.color !== 'string' ||
    record.color.trim().length === 0 ||
    record.color.length > MAX_COLOR_LENGTH
  ) {
    return false;
  }
  if (!Array.isArray(record.matrix) || record.matrix.length === 0 || record.matrix.length > MAX_SHAPE_DIM) {
    return false;
  }

  const firstRow = record.matrix[0];
  if (!Array.isArray(firstRow) || firstRow.length === 0 || firstRow.length > MAX_SHAPE_DIM) {
    return false;
  }

  let hasOccupiedCell = false;
  for (const row of record.matrix) {
    if (!Array.isArray(row) || row.length !== firstRow.length) return false;
    for (const cell of row) {
      if (typeof cell !== 'boolean') return false;
      if (cell) hasOccupiedCell = true;
    }
  }
  return hasOccupiedCell;
}

function validateSavedGame(raw: unknown): SavedGameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  if (record.mode !== 'classic' && record.mode !== 'daily') return null;
  if (record.mode === 'daily') {
    if (typeof record.dateKey !== 'string' || !DATE_KEY_PATTERN.test(record.dateKey)) {
      return null;
    }
  } else if (record.dateKey !== undefined && typeof record.dateKey !== 'string') {
    return null;
  }

  const seed = Number(record.seed);
  const score = Number(record.score);
  const comboStreak = Number(record.comboStreak);
  const hintsLeft = Number(record.hintsLeft);
  const updatedAt = Number(record.updatedAt);

  if (!Number.isInteger(seed) || seed <= 0) return null;
  if (!Number.isInteger(score) || score < 0 || score > MAX_LEADERBOARD_SCORE) return null;
  if (!Number.isInteger(comboStreak) || comboStreak < 0 || comboStreak > 1000) return null;
  if (!Number.isInteger(hintsLeft) || hintsLeft < 0 || hintsLeft > 99) return null;
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return null;
  if (typeof record.hasRevived !== 'boolean') return null;
  if (!isValidGrid(record.grid)) return null;

  if (!Array.isArray(record.shapes) || record.shapes.length !== 3) return null;
  for (const slot of record.shapes) {
    if (slot !== null && !isValidShape(slot)) return null;
  }

  return {
    mode: record.mode,
    ...(record.mode === 'daily' && typeof record.dateKey === 'string'
      ? { dateKey: record.dateKey }
      : {}),
    seed,
    grid: record.grid.map((row) => [...row]),
    shapes: record.shapes.map((slot) =>
      slot ? { matrix: slot.matrix.map((row: boolean[]) => [...row]), color: slot.color } : null,
    ),
    score,
    comboStreak,
    hasRevived: record.hasRevived,
    hintsLeft,
    updatedAt,
  };
}

/**
 * Validates and persists an active game snapshot to storage without throwing.
 *
 * @param state - Active run state to save.
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns `true` if saved cleanly, `false` if invalid or storage failed.
 */
export const saveActiveGame = (
  state: SavedGameState,
  storage: SavedGameStorage = safeStorage,
): boolean => {
  const validated = validateSavedGame(state);
  if (!validated) return false;
  try {
    storage.setItem(SAVED_GAME_STORAGE_KEY, JSON.stringify(validated));
    return true;
  } catch {
    return false;
  }
};

/**
 * Loads and strictly validates a saved in-progress game from storage.
 * Returns `null` if absent, malformed, or failing structural invariants.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Validated `SavedGameState` or `null`.
 */
export const loadActiveGame = (
  storage: SavedGameStorage = safeStorage,
): SavedGameState | null => {
  try {
    const raw = storage.getItem(SAVED_GAME_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return validateSavedGame(parsed);
  } catch {
    return null;
  }
};

/**
 * Removes any persisted active game snapshot from storage.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns `true` if removed without error, `false` otherwise.
 */
export const clearActiveGame = (storage: SavedGameStorage = safeStorage): boolean => {
  try {
    storage.removeItem(SAVED_GAME_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
};
