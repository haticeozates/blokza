import { random } from './seededRandom';

/** Two-dimensional 8×8 puzzle board storing CSS color tokens or `null` for empty cells. */
export type Grid = (string | null)[][];

/** Immutable puzzle piece definition with its occupancy matrix and CSS color token. */
export type Shape = {
  /** Rectangular boolean occupancy matrix (`true` = occupied cell). */
  matrix: boolean[][];
  /** CSS color token applied when rendering or placing the piece. */
  color: string;
};

/** Result of clearing completed rows and columns from a grid. */
export type ClearLinesResult = {
  /** Updated grid with completed rows and columns reset to `null`. */
  newGrid: Grid;
  /** Total number of cleared rows plus cleared columns. */
  clearedCount: number;
  /** Zero-based indices of cleared rows. */
  clearedRows: number[];
  /** Zero-based indices of cleared columns. */
  clearedCols: number[];
};

/** Board width and height in cells (`8×8`). */
export const GRID_SIZE = 8;

/**
 * Allocates a fresh empty `GRID_SIZE × GRID_SIZE` board filled with `null`.
 *
 * @returns Empty `Grid`.
 */
export const createEmptyGrid = (): Grid =>
  Array.from({ length: GRID_SIZE }, () => Array<string | null>(GRID_SIZE).fill(null));

const colors = [
  'var(--color-1)',
  'var(--color-2)',
  'var(--color-3)',
  'var(--color-4)',
  'var(--color-5)',
  'var(--color-6)',
] as const;

/** Complete catalog of 39 playable polyomino pieces and their theme color tokens. */
export const SHAPES: Shape[] = [
  // Squares
  { matrix: [[true]], color: colors[0] },
  { matrix: [[true, true], [true, true]], color: colors[1] },
  { matrix: [[true, true, true], [true, true, true], [true, true, true]], color: colors[2] },

  // Lines
  { matrix: [[true, true]], color: colors[3] },
  { matrix: [[true], [true]], color: colors[3] },
  { matrix: [[true, true, true]], color: colors[4] },
  { matrix: [[true], [true], [true]], color: colors[4] },
  { matrix: [[true, true, true, true]], color: colors[5] },
  { matrix: [[true], [true], [true], [true]], color: colors[5] },
  { matrix: [[true, true, true, true, true]], color: colors[0] },
  { matrix: [[true], [true], [true], [true], [true]], color: colors[0] },

  // Small L (2×2)
  { matrix: [[true, false], [true, true]], color: colors[0] },
  { matrix: [[false, true], [true, true]], color: colors[1] },
  { matrix: [[true, true], [true, false]], color: colors[2] },
  { matrix: [[true, true], [false, true]], color: colors[3] },

  // Large L (3×3)
  { matrix: [[true, false, false], [true, false, false], [true, true, true]], color: colors[4] },
  { matrix: [[false, false, true], [false, false, true], [true, true, true]], color: colors[5] },
  { matrix: [[true, true, true], [true, false, false], [true, false, false]], color: colors[0] },
  { matrix: [[true, true, true], [false, false, true], [false, false, true]], color: colors[1] },

  // Medium L (3×2 / 2×3)
  { matrix: [[true, false], [true, false], [true, true]], color: colors[2] },
  { matrix: [[false, true], [false, true], [true, true]], color: colors[3] },
  { matrix: [[true, true], [true, false], [true, false]], color: colors[4] },
  { matrix: [[true, true], [false, true], [false, true]], color: colors[5] },
  { matrix: [[true, true, true], [true, false, false]], color: colors[0] },
  { matrix: [[true, true, true], [false, false, true]], color: colors[1] },
  { matrix: [[true, false, false], [true, true, true]], color: colors[2] },
  { matrix: [[false, false, true], [true, true, true]], color: colors[3] },

  // T-shapes
  { matrix: [[true, true, true], [false, true, false]], color: colors[4] },
  { matrix: [[false, true, false], [true, true, true]], color: colors[5] },
  { matrix: [[true, false], [true, true], [true, false]], color: colors[0] },
  { matrix: [[false, true], [true, true], [false, true]], color: colors[1] },

  // Z & S shapes
  { matrix: [[true, true, false], [false, true, true]], color: colors[0] },
  { matrix: [[false, true, true], [true, true, false]], color: colors[1] },
  { matrix: [[true, false], [true, true], [false, true]], color: colors[2] },
  { matrix: [[false, true], [true, true], [true, false]], color: colors[3] },

  // Diagonals
  { matrix: [[true, false], [false, true]], color: colors[4] },
  { matrix: [[false, true], [true, false]], color: colors[5] },
  { matrix: [[true, false, false], [false, true, false], [false, false, true]], color: colors[0] },
  { matrix: [[false, false, true], [false, true, false], [true, false, false]], color: colors[1] },
];

/**
 * Draws a batch of `count` random shapes using the active PRNG. When `grid` is
 * supplied, attempts fair dealing so every drawn piece (or at least one piece)
 * can fit somewhere on the current board.
 *
 * @param count - Number of shapes to generate (defaults to `3`).
 * @param grid - Optional current board state used for solvability filtering.
 * @returns Array of drawn `Shape` items.
 */
export const getRandomShapes = (count = 3, grid?: Grid): (Shape | null)[] => {
  let bestShapes: Shape[] = [];

  for (let attempt = 0; attempt < 50; attempt++) {
    const shapes: Shape[] = [];
    for (let i = 0; i < count; i++) {
      const randomIndex = Math.floor(random() * SHAPES.length);
      shapes.push(SHAPES[randomIndex]);
    }

    bestShapes = shapes;

    if (!grid) return shapes;

    let allFit = true;
    for (const shape of shapes) {
      let shapeFits = false;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (canPlaceShape(grid, shape, r, c)) {
            shapeFits = true;
            break;
          }
        }
        if (shapeFits) break;
      }
      if (!shapeFits) {
        allFit = false;
        break;
      }
    }

    if (allFit) {
      return shapes;
    }
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const shapes: Shape[] = [];
    for (let i = 0; i < count; i++) {
      const randomIndex = Math.floor(random() * SHAPES.length);
      shapes.push(SHAPES[randomIndex]);
    }

    bestShapes = shapes;

    if (!grid || !checkGameOver(grid, shapes)) {
      return shapes;
    }
  }

  return bestShapes;
};

/**
 * Checks whether `shape` can be placed with its top-left corner at `(startRow, startCol)`
 * without going out of bounds or overlapping an occupied cell.
 *
 * @param grid - Current 8×8 board.
 * @param shape - Piece to test.
 * @param startRow - Target top-left row index.
 * @param startCol - Target top-left column index.
 * @returns `true` if every occupied cell in `shape` lands on an empty in-bounds cell.
 */
export const canPlaceShape = (
  grid: Grid,
  shape: Shape,
  startRow: number,
  startCol: number,
): boolean => {
  const matrix = shape.matrix;
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        const gridRow = startRow + r;
        const gridCol = startCol + c;
        if (
          gridRow < 0 ||
          gridRow >= GRID_SIZE ||
          gridCol < 0 ||
          gridCol >= GRID_SIZE ||
          grid[gridRow][gridCol] !== null
        ) {
          return false;
        }
      }
    }
  }
  return true;
};

/**
 * Returns a new grid with `shape` stamped onto `(startRow, startCol)`.
 * Does not mutate the input `grid`.
 *
 * @param grid - Current 8×8 board.
 * @param shape - Piece to place.
 * @param startRow - Top-left row index.
 * @param startCol - Top-left column index.
 * @returns Cloned `Grid` containing the placed piece.
 */
export const placeShape = (
  grid: Grid,
  shape: Shape,
  startRow: number,
  startCol: number,
): Grid => {
  const newGrid = grid.map((row) => [...row]);
  const matrix = shape.matrix;
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        newGrid[startRow + r][startCol + c] = shape.color;
      }
    }
  }
  return newGrid;
};

/**
 * Detects every completely filled row and column, clears them simultaneously
 * (handling row/column intersections cleanly), and returns the updated grid
 * alongside cleared line metadata.
 *
 * @param grid - Current 8×8 board.
 * @returns Updated grid and cleared row/column counts and indices.
 */
export const clearFullLines = (grid: Grid): ClearLinesResult => {
  const rowsToClear = new Set<number>();
  const colsToClear = new Set<number>();

  for (let r = 0; r < GRID_SIZE; r++) {
    if (grid[r].every((cell) => cell !== null)) {
      rowsToClear.add(r);
    }
  }

  for (let c = 0; c < GRID_SIZE; c++) {
    let colFull = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (grid[r][c] === null) {
        colFull = false;
        break;
      }
    }
    if (colFull) {
      colsToClear.add(c);
    }
  }

  const newGrid = grid.map((row) => [...row]);

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (rowsToClear.has(r) || colsToClear.has(c)) {
        newGrid[r][c] = null;
      }
    }
  }

  const clearedCount = rowsToClear.size + colsToClear.size;
  return {
    newGrid,
    clearedCount,
    clearedRows: Array.from(rowsToClear),
    clearedCols: Array.from(colsToClear),
  };
};

/**
 * Determines whether the game has ended (at least one remaining tray piece
 * exists, and none of the remaining pieces can be placed anywhere on `grid`).
 *
 * @param grid - Current 8×8 board.
 * @param shapes - Active tray slots (`null` denotes an already-used slot).
 * @returns `true` if no valid move remains, `false` otherwise.
 */
export const checkGameOver = (grid: Grid, shapes: (Shape | null)[]): boolean => {
  if (shapes.every((shape) => shape === null)) return false;

  for (const shape of shapes) {
    if (!shape) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlaceShape(grid, shape, r, c)) {
          return false;
        }
      }
    }
  }
  return true;
};

/**
 * Draws a single random shape from `SHAPES` using the active PRNG.
 *
 * @returns Random `Shape`.
 */
export const getRandomShape = (): Shape => {
  const randomIndex = Math.floor(random() * SHAPES.length);
  return SHAPES[randomIndex];
};

/**
 * Rotates a shape matrix 90 degrees clockwise while preserving its color token.
 *
 * @param shape - Original piece.
 * @returns New clockwise-rotated `Shape`.
 */
export const rotateShape = (shape: Shape): Shape => {
  const matrix = shape.matrix;
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const newMatrix: boolean[][] = [];

  for (let c = 0; c < cols; c++) {
    newMatrix[c] = [];
    for (let r = 0; r < rows; r++) {
      newMatrix[c][r] = matrix[rows - 1 - r][c];
    }
  }

  return { matrix: newMatrix, color: shape.color };
};

/**
 * Builds the scripted board and single-piece tray for tutorial steps `1..3`.
 *
 * @param step - Tutorial step index (`1`, `2`, or `3`).
 * @returns Preset `{ grid, shapes }` state.
 */
export const buildTutorialState = (step: number): { grid: Grid; shapes: (Shape | null)[] } => {
  if (step === 1) {
    return {
      grid: createEmptyGrid(),
      shapes: [null, { matrix: [[true, true], [true, true]], color: 'var(--color-2)' }, null],
    };
  }
  if (step === 2) {
    const tGrid = createEmptyGrid();
    for (let c = 0; c < GRID_SIZE; c++) {
      if (c < 2 || c > 4) tGrid[6][c] = 'var(--color-1)';
    }
    return {
      grid: tGrid,
      shapes: [null, { matrix: [[true, true, true]], color: 'var(--color-4)' }, null],
    };
  }
  const tGrid = createEmptyGrid();
  for (let c = 0; c < GRID_SIZE; c++) {
    if (c < 3 || c > 5) tGrid[6][c] = 'var(--color-5)';
  }
  for (let r = 0; r < GRID_SIZE; r++) {
    if (r < 4 || r > 6) tGrid[r][4] = 'var(--color-6)';
  }
  return {
    grid: tGrid,
    shapes: [
      null,
      {
        matrix: [
          [true, true, true],
          [true, true, true],
          [true, true, true],
        ],
        color: 'var(--color-3)',
      },
      null,
    ],
  };
};

/**
 * Verifies whether `(row, col)` matches the guided target anchor for a given
 * interactive tutorial step.
 *
 * @param step - Active tutorial step (`1..3`).
 * @param row - Target top-left row index.
 * @param col - Target top-left column index.
 * @returns `true` if the placement matches the tutorial prompt.
 */
export const isTutorialDropValid = (step: number, row: number, col: number): boolean =>
  (step === 1 && row === 3 && col === 3) ||
  (step === 2 && row === 6 && col === 2) ||
  (step === 3 && row === 4 && col === 3);

/** Recommended legal placement returned by `findBestMove`. */
export interface SuggestedMove {
  /** Zero-based index of the recommended piece in `shapes`. */
  shapeIndex: number;
  /** Target top-left row index (`0..7`). */
  row: number;
  /** Target top-left column index (`0..7`). */
  col: number;
  /** Number of rows and columns that will clear upon placement. */
  clearedCount: number;
}

/**
 * Checks whether every cell on the 8×8 board is empty (`null`).
 * Used to detect All-Clear board wipes (`+1,000` bonus).
 *
 * @param grid - Current 8×8 board.
 * @returns `true` if all 64 cells are `null`.
 */
export const isBoardEmpty = (grid: Grid): boolean =>
  grid.every((row) => row.every((cell) => cell === null));

const countIsolatedHoles = (grid: Grid): number => {
  let holes = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) continue;
      const topBlocked = r === 0 || grid[r - 1][c] !== null;
      const bottomBlocked = r === GRID_SIZE - 1 || grid[r + 1][c] !== null;
      const leftBlocked = c === 0 || grid[r][c - 1] !== null;
      const rightBlocked = c === GRID_SIZE - 1 || grid[r][c + 1] !== null;
      if (topBlocked && bottomBlocked && leftBlocked && rightBlocked) {
        holes++;
      }
    }
  }
  return holes;
};

/**
 * Evaluates every legal placement across the active tray pieces using a pure
 * deterministic heuristic (`clearedCount * 100 + adjacencyScore + centerBonus - holesCreated * 12`,
 * plus an All-Clear bonus) to power the Smart Hint feature.
 *
 * @param grid - Current 8×8 board.
 * @param shapes - Active tray slots (`null` denotes an already-used slot).
 * @returns Highest-scoring `SuggestedMove`, or `null` when no legal move exists.
 */
export const findBestMove = (grid: Grid, shapes: (Shape | null)[]): SuggestedMove | null => {
  const baselineHoles = countIsolatedHoles(grid);
  let bestMove: SuggestedMove | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (let shapeIndex = 0; shapeIndex < shapes.length; shapeIndex++) {
    const shape = shapes[shapeIndex];
    if (!shape) continue;

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        if (!canPlaceShape(grid, shape, row, col)) continue;

        const placed = placeShape(grid, shape, row, col);
        const { newGrid, clearedCount } = clearFullLines(placed);

        let adjacencyScore = 0;
        let centerBonus = 0;
        const matrix = shape.matrix;

        for (let r = 0; r < matrix.length; r++) {
          for (let c = 0; c < matrix[r].length; c++) {
            if (!matrix[r][c]) continue;
            const gr = row + r;
            const gc = col + c;

            // Reward snug contact with existing filled cells or board borders
            if (gr === 0 || grid[gr - 1][gc] !== null) adjacencyScore += 2;
            if (gr === GRID_SIZE - 1 || grid[gr + 1][gc] !== null) adjacencyScore += 2;
            if (gc === 0 || grid[gr][gc - 1] !== null) adjacencyScore += 2;
            if (gc === GRID_SIZE - 1 || grid[gr][gc + 1] !== null) adjacencyScore += 2;

            // Gentle preference for keeping open options near the center
            const distFromCenter = Math.abs(gr - 3.5) + Math.abs(gc - 3.5);
            centerBonus += Math.max(0, 4 - distFromCenter);
          }
        }

        const holesCreated = Math.max(0, countIsolatedHoles(newGrid) - baselineHoles);
        const allClearBonus = clearedCount > 0 && isBoardEmpty(newGrid) ? 500 : 0;
        const moveScore =
          clearedCount * 100 + adjacencyScore + centerBonus - holesCreated * 12 + allClearBonus;

        if (moveScore > bestScore) {
          bestScore = moveScore;
          bestMove = { shapeIndex, row, col, clearedCount };
        }
      }
    }
  }

  return bestMove;
};
