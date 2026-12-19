import type { Grid } from './gameLogic';

/** Inclusive starting row/column index of the center 6×6 revive clear zone. */
export const REVIVE_START = 1;

/** Inclusive ending row/column index of the center 6×6 revive clear zone. */
export const REVIVE_END = 6;

/**
 * Collects coordinate keys (`"row-col"`) of every occupied cell inside the
 * center 6×6 revive zone (`1..6 × 1..6`).
 *
 * @param grid - Current 8×8 board.
 * @returns Array of `"row-col"` cell coordinate keys to clear.
 */
export const getReviveClearCells = (grid: Grid): string[] => {
  const cells: string[] = [];
  for (let row = REVIVE_START; row <= REVIVE_END; row++) {
    for (let col = REVIVE_START; col <= REVIVE_END; col++) {
      const value = grid[row]?.[col];
      if (value !== null && value !== undefined) {
        cells.push(`${row}-${col}`);
      }
    }
  }
  return cells;
};

/**
 * Returns a new grid with all specified `"row-col"` coordinates cleared to `null`,
 * leaving outer cells intact and without mutating the input `grid`.
 *
 * @param grid - Current 8×8 board.
 * @param cells - Coordinate keys (`"row-col"`) to clear.
 * @returns Updated `Grid`.
 */
export const applyReviveClear = (grid: Grid, cells: string[]): Grid => {
  const next = grid.map((row) => [...row]);
  cells.forEach((key) => {
    const [row, col] = key.split('-').map(Number);
    if (Number.isInteger(row) && Number.isInteger(col) && next[row]?.[col] !== undefined) {
      next[row][col] = null;
    }
  });
  return next;
};
