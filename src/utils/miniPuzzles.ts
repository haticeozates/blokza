import { createEmptyGrid, type Grid, type Shape } from './gameLogic';
import { safeStorage } from './storage';

/** Storage key for persisted completed Mini Puzzle IDs. */
export const MINI_PUZZLES_STORAGE_KEY = 'bb_mini_puzzles_v1';

/** Supported Mini Puzzle victory conditions. */
export type MiniPuzzleGoalType = 'clear_lines' | 'all_clear' | 'combo';

/** Difficulty tier for a Mini Puzzle level. */
export type MiniPuzzleDifficulty = 'easy' | 'medium' | 'hard';

/** Minimal storage interface accepted by Mini Puzzle progression helpers. */
export type MiniPuzzleStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Handcrafted, mathematically verified Mini Puzzle level definition. */
export interface MiniPuzzle {
  /** Stable unique puzzle identifier (`1..12`). */
  id: number;
  /** Localized display title. */
  title: { tr: string; en: string };
  /** Victory condition (`clear_lines`, `all_clear`, or single-move multi-line `combo`). */
  goalType: MiniPuzzleGoalType;
  /** Target count (lines cleared for `clear_lines`, simultaneous lines for `combo`, `1` for `all_clear`). */
  goalTarget: number;
  /** Maximum placements permitted to satisfy the goal (`1..4`). */
  maxMoves: number;
  /** Difficulty badge tier. */
  difficulty: MiniPuzzleDifficulty;
  /** Starting 8×8 board layout. */
  initialGrid: Grid;
  /** Exact sequence/set of pieces available for the puzzle. */
  pieces: Shape[];
}

const C1 = 'var(--color-1)';
const C2 = 'var(--color-2)';
const C3 = 'var(--color-3)';
const C4 = 'var(--color-4)';
const C5 = 'var(--color-5)';
const C6 = 'var(--color-6)';

const COLOR_MAP: Record<string, string> = {
  '1': C1,
  '2': C2,
  '3': C3,
  '4': C4,
  '5': C5,
  '6': C6,
};

/**
 * Helper building an 8×8 `Grid` from 8 concise ASCII rows (`.` = empty, `1`..`6` = `--color-1..6`).
 */
function parseGridPattern(rows: readonly string[]): Grid {
  const grid = createEmptyGrid();
  for (let r = 0; r < 8; r++) {
    const line = rows[r] ?? '........';
    for (let c = 0; c < 8; c++) {
      const ch = line[c];
      grid[r][c] = COLOR_MAP[ch] ?? null;
    }
  }
  return grid;
}

const piece = (matrix: boolean[][], color: string): Shape => ({ matrix, color });

/**
 * Curated catalog of 12 handcrafted Mini Puzzles spanning Easy (1–4),
 * Medium (5–8), and Hard (9–12), mixing line clears, All-Clears, and multi-line combos.
 */
export const MINI_PUZZLES: readonly MiniPuzzle[] = [
  {
    id: 1,
    title: { tr: 'İlk Çizgi', en: 'First Line' },
    goalType: 'clear_lines',
    goalTarget: 1,
    maxMoves: 1,
    difficulty: 'easy',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '........',
      '..2.....',
      '111111..',
      '.....3..',
      '........',
      '........',
    ]),
    pieces: [piece([[true, true]], C2)],
  },
  {
    id: 2,
    title: { tr: 'Tertemiz Başlangıç', en: 'Clean Sweep' },
    goalType: 'all_clear',
    goalTarget: 1,
    maxMoves: 1,
    difficulty: 'easy',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '........',
      '33333...',
      '........',
      '........',
      '........',
      '........',
    ]),
    pieces: [piece([[true, true, true]], C3)],
  },
  {
    id: 3,
    title: { tr: 'Çifte Kesişim', en: 'Double Cross' },
    goalType: 'combo',
    goalTarget: 2,
    maxMoves: 1,
    difficulty: 'easy',
    initialGrid: parseGridPattern([
      '....4...',
      '....4...',
      '....4...',
      '....4...',
      '5555.555',
      '....4...',
      '....4...',
      '....4...',
    ]),
    pieces: [piece([[true]], C5)],
  },
  {
    id: 4,
    title: { tr: 'İkiz Satırlar', en: 'Twin Rows' },
    goalType: 'clear_lines',
    goalTarget: 2,
    maxMoves: 2,
    difficulty: 'easy',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '111111..',
      '........',
      '........',
      '22...222',
      '........',
      '........',
    ]),
    pieces: [piece([[true, true]], C1), piece([[true, true, true]], C2)],
  },
  {
    id: 5,
    title: { tr: 'Kare Temizliği', en: 'Square Wipe' },
    goalType: 'all_clear',
    goalTarget: 1,
    maxMoves: 2,
    difficulty: 'medium',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '........',
      '44..44..',
      '44..44..',
      '........',
      '........',
      '........',
    ]),
    pieces: [
      piece(
        [
          [true, true],
          [true, true],
        ],
        C4,
      ),
      piece(
        [
          [true, true],
          [true, true],
        ],
        C5,
      ),
    ],
  },
  {
    id: 6,
    title: { tr: 'Üçlü Patlama', en: 'Triple Strike' },
    goalType: 'combo',
    goalTarget: 3,
    maxMoves: 1,
    difficulty: 'medium',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '666.6666',
      '222.2222',
      '333.3333',
      '........',
      '........',
      '........',
    ]),
    pieces: [piece([[true], [true], [true]], C6)],
  },
  {
    id: 7,
    title: { tr: 'Köşe Kilidi', en: 'Corner Lock' },
    goalType: 'clear_lines',
    goalTarget: 3,
    maxMoves: 2,
    difficulty: 'medium',
    initialGrid: parseGridPattern([
      '..111111',
      '.2......',
      '1.......',
      '1.......',
      '1.......',
      '1.......',
      '1..33333',
      '1.......',
    ]),
    pieces: [
      piece(
        [
          [true, true],
          [true, false],
        ],
        C1,
      ),
      piece([[true, true, true]], C3),
    ],
  },
  {
    id: 8,
    title: { tr: 'Çift Sütun', en: 'Twin Columns' },
    goalType: 'all_clear',
    goalTarget: 1,
    maxMoves: 2,
    difficulty: 'medium',
    initialGrid: parseGridPattern([
      '..55....',
      '..55....',
      '..55....',
      '..55....',
      '........',
      '........',
      '........',
      '..55....',
    ]),
    pieces: [piece([[true], [true], [true]], C5), piece([[true], [true], [true]], C2)],
  },
  {
    id: 9,
    title: { tr: 'Büyük Kesişim', en: 'Grand Cross' },
    goalType: 'combo',
    goalTarget: 4,
    maxMoves: 2,
    difficulty: 'hard',
    initialGrid: parseGridPattern([
      '...12...',
      '...12...',
      '...12...',
      '.11..111',
      '222..222',
      '...12...',
      '...12...',
      '...12...',
    ]),
    pieces: [
      piece([[true]], C3),
      piece(
        [
          [true, true],
          [true, true],
        ],
        C4,
      ),
    ],
  },
  {
    id: 10,
    title: { tr: 'T-Tam Temizlik', en: 'T-Wipeout' },
    goalType: 'all_clear',
    goalTarget: 1,
    maxMoves: 3,
    difficulty: 'hard',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '........',
      '........',
      '........',
      '33...333',
      '333.3...',
      '........',
    ]),
    pieces: [
      piece(
        [
          [true, true, true],
          [false, true, false],
        ],
        C6,
      ),
      piece([[true, true]], C2),
      piece([[true]], C1),
    ],
  },
  {
    id: 11,
    title: { tr: 'Dörtlü Zincir', en: 'Four-Line Chain' },
    goalType: 'clear_lines',
    goalTarget: 4,
    maxMoves: 3,
    difficulty: 'hard',
    initialGrid: parseGridPattern([
      '....4...',
      '....4...',
      '1111.11.',
      '2222.222',
      '....4...',
      '....4...',
      '55554..5',
      '....4...',
    ]),
    pieces: [
      piece([[true]], C2),
      piece([[true], [true]], C4),
      piece([[true, true, true]], C5),
    ],
  },
  {
    id: 12,
    title: { tr: 'Usta Temizliği', en: 'Master All-Clear' },
    goalType: 'all_clear',
    goalTarget: 1,
    maxMoves: 4,
    difficulty: 'hard',
    initialGrid: parseGridPattern([
      '........',
      '........',
      '11..11..',
      '22..2...',
      '333333..',
      '........',
      '........',
      '........',
    ]),
    pieces: [
      piece(
        [
          [true, true],
          [true, true],
        ],
        C1,
      ),
      piece([[true, true, true]], C2),
      piece([[true, true]], C3),
      piece([[true, true]], C4),
    ],
  },
];

/**
 * Looks up a Mini Puzzle definition by numeric ID.
 *
 * @param id - Puzzle ID (`1..12`).
 * @returns Matching `MiniPuzzle` or `null` when not found.
 */
export const getMiniPuzzleById = (id: number): MiniPuzzle | null =>
  MINI_PUZZLES.find((puzzle) => puzzle.id === id) ?? null;

/**
 * Returns a fresh deep clone of a Mini Puzzle's starting 8×8 grid.
 *
 * @param puzzle - Source `MiniPuzzle`.
 * @returns Cloned `Grid`.
 */
export const cloneMiniPuzzleGrid = (puzzle: MiniPuzzle): Grid =>
  puzzle.initialGrid.map((row) => [...row]);

const VALID_PUZZLE_IDS = new Set(MINI_PUZZLES.map((puzzle) => puzzle.id));

/**
 * Safely reads the sorted list of completed Mini Puzzle IDs from storage.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Sorted array of unique valid completed puzzle IDs.
 */
export const readCompletedPuzzleIds = (storage: MiniPuzzleStorage = safeStorage): number[] => {
  try {
    const raw = storage.getItem(MINI_PUZZLES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<number>();
    for (const item of parsed) {
      if (typeof item === 'number' && Number.isInteger(item) && VALID_PUZZLE_IDS.has(item)) {
        unique.add(item);
      }
    }
    return Array.from(unique).sort((a, b) => a - b);
  } catch {
    return [];
  }
};

/**
 * Marks a Mini Puzzle ID as completed in storage (idempotent) and returns the
 * updated sorted list of completed IDs.
 *
 * @param id - Completed Mini Puzzle ID (`1..12`).
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Updated sorted array of completed puzzle IDs.
 */
export const markPuzzleCompleted = (
  id: number,
  storage: MiniPuzzleStorage = safeStorage,
): number[] => {
  const existing = readCompletedPuzzleIds(storage);
  if (!VALID_PUZZLE_IDS.has(id)) return existing;
  if (existing.includes(id)) return existing;

  const updated = [...existing, id].sort((a, b) => a - b);
  try {
    storage.setItem(MINI_PUZZLES_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota/security storage errors.
  }
  return updated;
};
