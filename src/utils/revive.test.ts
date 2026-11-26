import { describe, expect, it } from 'vitest';
import { createEmptyGrid } from './gameLogic';
import { applyReviveClear, getReviveClearCells } from './revive';

describe('revive bonus helpers', () => {
  it('targets only filled cells inside the center revive zone', () => {
    const grid = createEmptyGrid();
    grid[0][0] = 'outside';
    grid[1][1] = 'inside';
    grid[3][4] = 'inside';
    grid[6][6] = 'inside';
    grid[7][7] = 'outside';

    expect(getReviveClearCells(grid)).toEqual(['1-1', '3-4', '6-6']);
  });

  it('clears targeted revive cells without touching outer blocks', () => {
    const grid = createEmptyGrid();
    grid[0][0] = 'outside';
    grid[2][2] = 'inside';
    grid[6][6] = 'inside';
    const next = applyReviveClear(grid, ['2-2', '6-6']);

    expect(next[0][0]).toBe('outside');
    expect(next[2][2]).toBeNull();
    expect(next[6][6]).toBeNull();
  });
});
