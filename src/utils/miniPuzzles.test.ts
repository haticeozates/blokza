import { describe, expect, it } from 'vitest';
import {
  GRID_SIZE,
  canPlaceShape,
  clearFullLines,
  placeShape,
  type Grid,
  type Shape,
} from './gameLogic';
import {
  MINI_PUZZLES,
  MINI_PUZZLES_STORAGE_KEY,
  cloneMiniPuzzleGrid,
  getMiniPuzzleById,
  markPuzzleCompleted,
  readCompletedPuzzleIds,
  type MiniPuzzle,
} from './miniPuzzles';

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

const isGridEmpty = (grid: Grid): boolean =>
  grid.every((row) => row.every((cell) => cell === null));

const countShapeCells = (shape: Shape): number =>
  shape.matrix.reduce(
    (sum, row) => sum + row.reduce((rowSum, cell) => rowSum + (cell ? 1 : 0), 0),
    0,
  );

/**
 * Exact soundness-preserving DFS solver verifying that a `MiniPuzzle` can
 * satisfy its victory condition (`clear_lines`, `all_clear`, or single-move
 * `combo`) within `puzzle.maxMoves` using each available piece at most once.
 */
function findPuzzleSolution(
  puzzle: MiniPuzzle,
): Array<{ pieceIndex: number; row: number; col: number }> | null {
  const pieceSizes = puzzle.pieces.map(countShapeCells);
  const visited = new Set<string>();

  const serializeState = (grid: Grid, usedMask: number, linesCleared: number): string => {
    const bits = grid
      .map((row) => row.map((cell) => (cell === null ? '0' : '1')).join(''))
      .join('');
    return `${usedMask}:${linesCleared}:${bits}`;
  };

  const canStillAllClear = (grid: Grid, remainingCells: number): boolean => {
    const rowCounts = new Array<number>(GRID_SIZE).fill(0);
    const colCounts = new Array<number>(GRID_SIZE).fill(0);
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c] !== null) {
          rowCounts[r]++;
          colCounts[c]++;
        }
      }
    }
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (grid[r][c] !== null) {
          const rowNeed = GRID_SIZE - rowCounts[r];
          const colNeed = GRID_SIZE - colCounts[c];
          if (rowNeed > remainingCells && colNeed > remainingCells) {
            return false;
          }
        }
      }
    }
    return true;
  };

  const dfs = (
    grid: Grid,
    usedMask: number,
    movesUsed: number,
    totalCleared: number,
    path: Array<{ pieceIndex: number; row: number; col: number }>,
  ): Array<{ pieceIndex: number; row: number; col: number }> | null => {
    if (movesUsed >= puzzle.maxMoves) return null;

    const stateKey = serializeState(grid, usedMask, totalCleared);
    if (visited.has(stateKey)) return null;
    visited.add(stateKey);

    let remainingCellsTotal = 0;
    for (let i = 0; i < puzzle.pieces.length; i++) {
      if ((usedMask & (1 << i)) === 0) {
        remainingCellsTotal += pieceSizes[i];
      }
    }
    if (puzzle.goalType === 'all_clear' && !canStillAllClear(grid, remainingCellsTotal)) {
      return null;
    }

    for (let pieceIndex = 0; pieceIndex < puzzle.pieces.length; pieceIndex++) {
      if ((usedMask & (1 << pieceIndex)) !== 0) continue;
      const shape = puzzle.pieces[pieceIndex];
      const nextMask = usedMask | (1 << pieceIndex);

      // Collect legal placements and prioritize those that clear lines or touch occupied rows/cols.
      const candidates: Array<{
        row: number;
        col: number;
        nextGrid: Grid;
        clearedCount: number;
        score: number;
      }> = [];

      for (let row = 0; row < GRID_SIZE; row++) {
        for (let col = 0; col < GRID_SIZE; col++) {
          if (!canPlaceShape(grid, shape, row, col)) continue;
          const placed = placeShape(grid, shape, row, col);
          const { newGrid, clearedCount } = clearFullLines(placed);

          // Check immediate win before deeper recursion.
          const nextTotalCleared = totalCleared + clearedCount;
          if (
            (puzzle.goalType === 'clear_lines' && nextTotalCleared >= puzzle.goalTarget) ||
            (puzzle.goalType === 'all_clear' && isGridEmpty(newGrid)) ||
            (puzzle.goalType === 'combo' && clearedCount >= puzzle.goalTarget)
          ) {
            return [...path, { pieceIndex, row, col }];
          }

          if (movesUsed + 1 < puzzle.maxMoves) {
            // Heuristic priority: placements clearing lines or filling near-full rows/cols first.
            let maxLineFill = 0;
            for (let r = 0; r < shape.matrix.length; r++) {
              const rowFill = newGrid[row + r].filter((cell) => cell !== null).length;
              if (rowFill > maxLineFill) maxLineFill = rowFill;
            }
            candidates.push({
              row,
              col,
              nextGrid: newGrid,
              clearedCount,
              score: clearedCount * 100 + maxLineFill,
            });
          }
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      for (const candidate of candidates) {
        const solution = dfs(
          candidate.nextGrid,
          nextMask,
          movesUsed + 1,
          totalCleared + candidate.clearedCount,
          [...path, { pieceIndex, row: candidate.row, col: candidate.col }],
        );
        if (solution) return solution;
      }
    }

    return null;
  };

  return dfs(cloneMiniPuzzleGrid(puzzle), 0, 0, 0, []);
}

describe('miniPuzzles catalog & solver verification', () => {
  it('defines 12 well-formed puzzles spanning all difficulties and goal types', () => {
    expect(MINI_PUZZLES).toHaveLength(12);
    expect(MINI_PUZZLES.map((puzzle) => puzzle.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);

    const difficulties = new Set(MINI_PUZZLES.map((puzzle) => puzzle.difficulty));
    const goalTypes = new Set(MINI_PUZZLES.map((puzzle) => puzzle.goalType));
    expect(difficulties).toEqual(new Set(['easy', 'medium', 'hard']));
    expect(goalTypes).toEqual(new Set(['clear_lines', 'all_clear', 'combo']));

    for (const puzzle of MINI_PUZZLES) {
      expect(puzzle.title.tr.trim().length).toBeGreaterThan(0);
      expect(puzzle.title.en.trim().length).toBeGreaterThan(0);
      expect(puzzle.maxMoves).toBeGreaterThanOrEqual(1);
      expect(puzzle.maxMoves).toBeLessThanOrEqual(4);
      expect(puzzle.pieces.length).toBeGreaterThanOrEqual(puzzle.maxMoves);
      expect(puzzle.initialGrid).toHaveLength(GRID_SIZE);
      for (const row of puzzle.initialGrid) {
        expect(row).toHaveLength(GRID_SIZE);
      }
    }
  });

  it.each(MINI_PUZZLES.map((puzzle) => [puzzle.id, puzzle.title.en, puzzle] as const))(
    'verifies Puzzle #%i (%s) is deterministically solvable within maxMoves',
    (_id, _title, puzzle) => {
      const solution = findPuzzleSolution(puzzle);
      expect(solution).not.toBeNull();
      expect(solution!.length).toBeGreaterThanOrEqual(1);
      expect(solution!.length).toBeLessThanOrEqual(puzzle.maxMoves);
    },
  );

  it('looks up puzzles by ID and returns independent grid clones', () => {
    const puzzle = getMiniPuzzleById(1);
    expect(puzzle?.id).toBe(1);
    expect(getMiniPuzzleById(999)).toBeNull();

    const cloned = cloneMiniPuzzleGrid(puzzle!);
    cloned[0][0] = 'var(--color-6)';
    expect(puzzle!.initialGrid[0][0]).toBeNull();
  });

  it('persists completed puzzle IDs safely, idempotently, and in sorted order', () => {
    const storage = createMemoryStorage();
    expect(readCompletedPuzzleIds(storage)).toEqual([]);

    expect(markPuzzleCompleted(5, storage)).toEqual([5]);
    expect(markPuzzleCompleted(2, storage)).toEqual([2, 5]);
    expect(markPuzzleCompleted(5, storage)).toEqual([2, 5]);
    expect(markPuzzleCompleted(99, storage)).toEqual([2, 5]);
    expect(readCompletedPuzzleIds(storage)).toEqual([2, 5]);

    storage.setItem(MINI_PUZZLES_STORAGE_KEY, '[12, "bad", 3, 999, 3, -1]');
    expect(readCompletedPuzzleIds(storage)).toEqual([3, 12]);

    storage.setItem(MINI_PUZZLES_STORAGE_KEY, '{corrupt');
    expect(readCompletedPuzzleIds(storage)).toEqual([]);
  });
});
