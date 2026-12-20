import { describe, expect, it } from 'vitest';
import { createEmptyGrid } from './gameLogic';
import {
  SAVED_GAME_STORAGE_KEY,
  clearActiveGame,
  loadActiveGame,
  saveActiveGame,
  type SavedGameState,
} from './savedGame';

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
};

const createValidSavedState = (): SavedGameState => {
  const grid = createEmptyGrid();
  grid[0][0] = 'var(--color-1)';
  return {
    mode: 'daily',
    dateKey: '2026-12-20',
    seed: 123456,
    grid,
    shapes: [{ matrix: [[true, true]], color: 'var(--color-2)' }, null, { matrix: [[true]], color: 'var(--color-3)' }],
    score: 1450,
    comboStreak: 2,
    hasRevived: false,
    hintsLeft: 2,
    updatedAt: 1_766_188_800_000,
  };
};

describe('savedGame helpers', () => {
  it('roundtrips a valid saved game state and clears cleanly', () => {
    const storage = createMemoryStorage();
    const state = createValidSavedState();

    expect(saveActiveGame(state, storage)).toBe(true);
    expect(loadActiveGame(storage)).toEqual(state);

    expect(clearActiveGame(storage)).toBe(true);
    expect(loadActiveGame(storage)).toBeNull();
  });

  it('returns null on corrupt JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem(SAVED_GAME_STORAGE_KEY, '{not-valid-json');
    expect(loadActiveGame(storage)).toBeNull();
  });

  it('rejects wrong grid dimensions', () => {
    const storage = createMemoryStorage();
    const bad = {
      ...createValidSavedState(),
      grid: [[null, null], [null, null]],
    };
    storage.setItem(SAVED_GAME_STORAGE_KEY, JSON.stringify(bad));
    expect(loadActiveGame(storage)).toBeNull();
  });

  it('rejects negative scores and malformed shapes', () => {
    const storage = createMemoryStorage();
    const negativeScore = { ...createValidSavedState(), score: -50 };
    expect(saveActiveGame(negativeScore, storage)).toBe(false);

    storage.setItem(SAVED_GAME_STORAGE_KEY, JSON.stringify(negativeScore));
    expect(loadActiveGame(storage)).toBeNull();

    const badShapes = { ...createValidSavedState(), shapes: [{ matrix: [[false]], color: 'red' }, null, null] };
    storage.setItem(SAVED_GAME_STORAGE_KEY, JSON.stringify(badShapes));
    expect(loadActiveGame(storage)).toBeNull();
  });
});
