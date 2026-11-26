import type { Grid } from './gameLogic';

export const REVIVE_START = 1;
export const REVIVE_END = 6;

export const getReviveClearCells = (grid: Grid): string[] => {
  const cells: string[] = [];
  for (let row = REVIVE_START; row <= REVIVE_END; row++) {
    for (let col = REVIVE_START; col <= REVIVE_END; col++) {
      if (grid[row][col] !== null) {
        cells.push(`${row}-${col}`);
      }
    }
  }
  return cells;
};

export const applyReviveClear = (grid: Grid, cells: string[]): Grid => {
  const next = grid.map(row => [...row]);
  cells.forEach((key) => {
    const [row, col] = key.split('-').map(Number);
    if (Number.isInteger(row) && Number.isInteger(col) && next[row]?.[col] !== undefined) {
      next[row][col] = null;
    }
  });
  return next;
};
