import { describe, expect, it } from 'vitest';
import {
  canPlaceShape,
  checkGameOver,
  clearFullLines,
  createEmptyGrid,
  placeShape,
  rotateShape,
  type Shape,
} from './gameLogic';

const shape = (matrix: boolean[][], color = 'test-color'): Shape => ({ matrix, color });

describe('game logic', () => {
  it('places a shape only when it fits inside empty cells', () => {
    const grid = createEmptyGrid();
    const domino = shape([[true, true]]);

    expect(canPlaceShape(grid, domino, 0, 6)).toBe(true);
    expect(canPlaceShape(grid, domino, 0, 7)).toBe(false);

    const occupied = placeShape(grid, domino, 0, 6);
    expect(canPlaceShape(occupied, domino, 0, 6)).toBe(false);
  });

  it('clears completed rows and columns without double-counting intersections', () => {
    const grid = createEmptyGrid();
    for (let c = 0; c < 8; c++) grid[0][c] = 'row';
    for (let r = 0; r < 8; r++) grid[r][1] = 'col';

    const result = clearFullLines(grid);

    expect(result.clearedCount).toBe(2);
    expect(result.clearedRows).toEqual([0]);
    expect(result.clearedCols).toEqual([1]);
    expect(result.newGrid.flat().filter(Boolean)).toHaveLength(0);
  });

  it('detects game over only when no active shape can fit', () => {
    const fullGrid = createEmptyGrid().map((row) => row.map(() => 'filled'));
    const single = shape([[true]]);

    expect(checkGameOver(fullGrid, [single, null, null])).toBe(true);
    expect(checkGameOver(fullGrid, [null, null, null])).toBe(false);
  });

  it('rotates a matrix clockwise while preserving color', () => {
    const rotated = rotateShape(shape([[true, false], [true, true]], 'blue'));

    expect(rotated.color).toBe('blue');
    expect(rotated.matrix).toEqual([[true, true], [true, false]]);
  });
});
