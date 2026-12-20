import { describe, expect, it } from 'vitest';
import {
  PLAYER_STATS_STORAGE_KEY,
  readPlayerStats,
  recordLineStats,
  recordRunStats,
} from './playerStats';

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

describe('playerStats helpers', () => {
  it('accumulates live line clears, best combo, and all-clears safely', () => {
    const storage = createMemoryStorage();
    expect(readPlayerStats(storage)).toEqual({
      gamesPlayed: 0,
      totalLinesCleared: 0,
      bestCombo: 0,
      allClears: 0,
      totalScore: 0,
    });

    recordLineStats(2, 3, false, storage);
    const afterAllClear = recordLineStats(1, 2, true, storage);
    expect(afterAllClear).toEqual({
      gamesPlayed: 0,
      totalLinesCleared: 3,
      bestCombo: 3,
      allClears: 1,
      totalScore: 0,
    });
  });

  it('records completed run totals and clamps invalid values', () => {
    const storage = createMemoryStorage();
    recordLineStats(4, 2, false, storage);

    const updated = recordRunStats({ score: 2500, bestCombo: 5 }, storage);
    expect(updated).toEqual({
      gamesPlayed: 1,
      totalLinesCleared: 4,
      bestCombo: 5,
      allClears: 0,
      totalScore: 2500,
    });

    const afterNegative = recordRunStats({ score: -999 }, storage);
    expect(afterNegative.gamesPlayed).toBe(2);
    expect(afterNegative.totalScore).toBe(2500);
  });

  it('recovers cleanly from malformed stored stats JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem(PLAYER_STATS_STORAGE_KEY, 'not-json');
    expect(readPlayerStats(storage)).toEqual({
      gamesPlayed: 0,
      totalLinesCleared: 0,
      bestCombo: 0,
      allClears: 0,
      totalScore: 0,
    });
  });
});
