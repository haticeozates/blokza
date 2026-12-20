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
});
