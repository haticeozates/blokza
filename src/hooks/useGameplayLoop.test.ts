import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDailyChallengeSeed } from '../utils/dailyChallenge';
import { createEmptyGrid, findBestMove, type Grid } from '../utils/gameLogic';
import { loadActiveGame, saveActiveGame } from '../utils/savedGame';
import { sounds } from '../utils/sounds';
import { useGameTimers } from './useGameTimers';
import { useGameplayLoop } from './useGameplayLoop';
import { usePlayerProgress } from './usePlayerProgress';

function useGameplayTestHarness(todayKey = '2026-12-20') {
  const timers = useGameTimers();
  const announce = vi.fn();
  const addFloatingText = vi.fn();
  const resetDragInteraction = vi.fn();
  const refreshDateKeys = vi.fn();

  const progress = usePlayerProgress({
    todayKey,
    weekKey: '2026-12-14',
    onToast: addFloatingText,
    onAnnounce: announce,
  });

  const game = useGameplayLoop({
    todayKey,
    refreshDateKeys,
    timers,
    progress,
    announce,
    resetDragInteraction,
    addFloatingText,
  });

  return { game, progress };
}

describe('useGameplayLoop', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts a classic run with 3 shapes, 3 hints, and records daily streak', () => {
    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));

    act(() => {
      result.current.game.startPlaying();
    });

    expect(result.current.game.gameState).toBe('playing');
    expect(result.current.game.gameMode).toBe('classic');
    expect(result.current.game.shapes).toHaveLength(3);
    expect(result.current.game.hintsLeft).toBe(3);
    expect(result.current.progress.dailyStreak.currentStreak).toBe(1);
  });

  it('uses a deterministic Daily Challenge seed producing identical opening shapes', () => {
    const first = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      first.result.current.game.startDailyChallenge();
    });

    const second = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      second.result.current.game.startDailyChallenge();
    });

    expect(first.result.current.game.gameMode).toBe('daily');
    expect(first.result.current.game.mySeed).toBe(getDailyChallengeSeed('2026-12-20'));
    expect(first.result.current.game.shapes).toEqual(second.result.current.game.shapes);
  });

  it('auto-saves active state after a move and restores exact state on resume', () => {
    const first = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      first.result.current.game.startPlaying();
    });

    const move = findBestMove(first.result.current.game.grid, first.result.current.game.shapes);
    expect(move).not.toBeNull();
    const shape = first.result.current.game.shapes[move!.shapeIndex]!;

    act(() => {
      const placed = first.result.current.game.attemptPlaceShape(
        move!.shapeIndex,
        shape,
        move!.row,
        move!.col,
      );
      expect(placed).toBe(true);
    });

    const persisted = loadActiveGame();
    expect(persisted).not.toBeNull();
    expect(persisted!.score).toBe(first.result.current.game.score);
    expect(persisted!.score).toBeGreaterThan(0);

    const resumed = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      resumed.result.current.game.resumeSavedGame();
    });

    expect(resumed.result.current.game.gameState).toBe('playing');
    expect(resumed.result.current.game.score).toBe(persisted!.score);
    expect(resumed.result.current.game.grid).toEqual(persisted!.grid);
    expect(resumed.result.current.game.hintsLeft).toBe(persisted!.hintsLeft);
  });

  it('highlights the recommended move and decrements hintsLeft on Smart Hint', () => {
    const pickupSpy = vi.spyOn(sounds, 'playPickup');
    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));

    act(() => {
      result.current.game.startPlaying();
    });

    act(() => {
      result.current.game.useSmartHint(false);
    });

    expect(result.current.game.hintsLeft).toBe(2);
    expect(result.current.game.hintState).not.toBeNull();
    expect(result.current.game.hintState!.cells.size).toBeGreaterThan(0);
    expect(pickupSpy).toHaveBeenCalledTimes(1);
  });

  it('triggers gameOver, clears saved game, records stats, and plays gameover SFX when stuck', () => {
    const gameOverSfxSpy = vi.spyOn(sounds, 'playGameOver');

    // Checkerboard board: no row/col is full (no clears) and a 3x3 cannot fit anywhere
    const almostFullGrid: Grid = createEmptyGrid().map((row, r) =>
      row.map((_, c) => ((r + c) % 2 === 0 ? 'var(--color-1)' : null)),
    );
    almostFullGrid[0][0] = null;

    saveActiveGame({
      mode: 'classic',
      seed: 424242,
      grid: almostFullGrid,
      shapes: [
        { matrix: [[true]], color: 'var(--color-2)' },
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
      score: 500,
      comboStreak: 0,
      hasRevived: false,
      hintsLeft: 3,
      updatedAt: Date.now(),
    });

    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      result.current.game.resumeSavedGame();
    });

    act(() => {
      const placed = result.current.game.attemptPlaceShape(
        0,
        result.current.game.shapes[0]!,
        0,
        0,
      );
      expect(placed).toBe(true);
    });

    expect(result.current.game.gameOver).toBe(true);
    expect(loadActiveGame()).toBeNull();
    expect(gameOverSfxSpy).toHaveBeenCalledTimes(1);
    expect(result.current.progress.playerStats.gamesPlayed).toBe(1);
    expect(result.current.progress.playerStats.totalScore).toBe(525);
  });

  it('supports 1-step Undo move restoring exact board/score and invalidating on rotate', () => {
    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      result.current.game.startPlaying();
    });

    const initialGrid = result.current.game.grid;
    const initialShapes = result.current.game.shapes;
    const move = findBestMove(initialGrid, initialShapes)!;

    expect(result.current.game.canUndo).toBe(false);
    expect(result.current.game.undosLeft).toBe(2);

    act(() => {
      result.current.game.attemptPlaceShape(
        move.shapeIndex,
        initialShapes[move.shapeIndex]!,
        move.row,
        move.col,
      );
    });

    expect(result.current.game.score).toBeGreaterThan(0);
    expect(result.current.game.canUndo).toBe(true);

    act(() => {
      result.current.game.useUndoMove(false);
    });

    expect(result.current.game.score).toBe(0);
    expect(result.current.game.grid).toEqual(initialGrid);
    expect(result.current.game.shapes).toEqual(initialShapes);
    expect(result.current.game.undosLeft).toBe(1);
    expect(result.current.game.canUndo).toBe(false);

    // Placing again and rotating invalidates the undo snapshot
    act(() => {
      result.current.game.attemptPlaceShape(
        move.shapeIndex,
        initialShapes[move.shapeIndex]!,
        move.row,
        move.col,
      );
    });
    expect(result.current.game.canUndo).toBe(true);
    act(() => {
      result.current.game.useRotatePowerup();
    });
    expect(result.current.game.canUndo).toBe(false);
  });

  it('counts down 60s Blitz mode, triggers gameOver at 0, and records blitzBestScore', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));

    act(() => {
      result.current.game.startBlitzMode();
    });

    expect(result.current.game.gameMode).toBe('blitz');
    expect(result.current.game.blitzSecondsLeft).toBe(60);
    expect(loadActiveGame()).toBeNull();

    const move = findBestMove(result.current.game.grid, result.current.game.shapes)!;
    act(() => {
      result.current.game.attemptPlaceShape(
        move.shapeIndex,
        result.current.game.shapes[move.shapeIndex]!,
        move.row,
        move.col,
      );
    });

    const scoredPoints = result.current.game.score;
    expect(scoredPoints).toBeGreaterThan(0);
    expect(loadActiveGame()).toBeNull();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(result.current.game.blitzSecondsLeft).toBe(0);
    expect(result.current.game.gameOver).toBe(true);
    expect(result.current.progress.blitzBestScore).toBe(scoredPoints);
    vi.useRealTimers();
  });

  it('wins Mini Puzzle #3 (Double Cross), sets celebrationBanner, marks solved, and leaves saved classic game intact', () => {
    const allClearSpy = vi.spyOn(sounds, 'playAllClear');
    saveActiveGame({
      mode: 'classic',
      seed: 99999,
      grid: createEmptyGrid(),
      shapes: [{ matrix: [[true]], color: 'var(--color-1)' }, null, null],
      score: 1234,
      comboStreak: 1,
      hasRevived: false,
      hintsLeft: 3,
      updatedAt: Date.now(),
    });

    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));
    act(() => {
      result.current.game.startMiniPuzzle(3);
    });

    expect(result.current.game.gameMode).toBe('puzzle');
    expect(result.current.game.puzzleStatus).toBe('playing');
    expect(result.current.game.puzzleMovesLeft).toBe(1);

    // Puzzle #3 places a 1x1 at row 4, col 4 to clear row 4 & col 4 simultaneously (double)
    act(() => {
      const placed = result.current.game.attemptPlaceShape(
        0,
        result.current.game.shapes[0]!,
        4,
        4,
      );
      expect(placed).toBe(true);
    });

    expect(result.current.game.puzzleStatus).toBe('won');
    expect(result.current.game.celebrationBanner).toBe('allclear');
    expect(result.current.progress.completedPuzzleIds).toContain(3);
    expect(allClearSpy).toHaveBeenCalledTimes(1);
    // Saved classic game was NOT overwritten or cleared
    expect(loadActiveGame()?.score).toBe(1234);
  });

  it('loses Mini Puzzle #1 when the player places the piece without clearing the row', () => {
    const gameOverSpy = vi.spyOn(sounds, 'playGameOver');
    const { result } = renderHook(() => useGameplayTestHarness('2026-12-20'));

    act(() => {
      result.current.game.startMiniPuzzle(1);
    });

    // Drop the 1x2 piece at (0, 0) instead of (4, 6)
    act(() => {
      const placed = result.current.game.attemptPlaceShape(
        0,
        result.current.game.shapes[0]!,
        0,
        0,
      );
      expect(placed).toBe(true);
    });

    expect(result.current.game.puzzleStatus).toBe('lost');
    expect(result.current.game.puzzleMovesLeft).toBe(0);
    expect(result.current.progress.completedPuzzleIds).not.toContain(1);
    expect(gameOverSpy).toHaveBeenCalledTimes(1);
  });
});
