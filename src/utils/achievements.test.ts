import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS_STORAGE_KEY,
  evaluateAchievements,
  readUnlockedAchievementIds,
  syncUnlockedAchievements,
  type AchievementInput,
} from './achievements';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const emptyInput: AchievementInput = {
  gamesPlayed: 0,
  totalLinesCleared: 0,
  bestCombo: 0,
  allClears: 0,
  highScore: 0,
  bestStreak: 0,
  dailyBestScore: 0,
  blocksPlaced: 0,
};

describe('achievements', () => {
  it('evaluates all 8 badges with clamped progress and unlock flags', () => {
    const statuses = evaluateAchievements({
      gamesPlayed: 3,
      totalLinesCleared: 10,
      bestCombo: 5,
      allClears: 0,
      highScore: 4999,
      bestStreak: 3,
      dailyBestScore: 1200,
      blocksPlaced: 1500,
    });

    expect(statuses).toHaveLength(8);
    const byId = Object.fromEntries(statuses.map((item) => [item.id, item]));

    expect(byId.first_game.unlocked).toBe(true);
    expect(byId.first_game.current).toBe(1);
    expect(byId.line_hunter.unlocked).toBe(false);
    expect(byId.line_hunter.current).toBe(10);
    expect(byId.line_hunter.percent).toBe(40);
    expect(byId.combo_master.unlocked).toBe(true);
    expect(byId.all_clear.unlocked).toBe(false);
    expect(byId.score_5k.unlocked).toBe(false);
    expect(byId.score_5k.percent).toBe(99);
    expect(byId.streak_3.unlocked).toBe(true);
    expect(byId.daily_player.unlocked).toBe(true);
    expect(byId.blocks_1k.unlocked).toBe(true);
    expect(byId.blocks_1k.current).toBe(1000);
  });

  it('silently seeds existing unlocks on first load without spamming newlyUnlocked', () => {
    const storage = createMemoryStorage();
    const initial = syncUnlockedAchievements(
      { ...emptyInput, gamesPlayed: 2, highScore: 6000 },
      storage,
    );

    expect(initial.newlyUnlocked).toEqual([]);
    expect(readUnlockedAchievementIds(storage)).toEqual(['first_game', 'score_5k']);

    const next = syncUnlockedAchievements(
      { ...emptyInput, gamesPlayed: 2, highScore: 6000, allClears: 1 },
      storage,
    );
    expect(next.newlyUnlocked.map((item) => item.id)).toEqual(['all_clear']);
    expect(readUnlockedAchievementIds(storage)).toEqual(['first_game', 'score_5k', 'all_clear']);

    // Re-syncing identical metrics does not re-emit unlocked badges
    const repeated = syncUnlockedAchievements(
      { ...emptyInput, gamesPlayed: 2, highScore: 6000, allClears: 1 },
      storage,
    );
    expect(repeated.newlyUnlocked).toEqual([]);
  });

  it('handles malformed persisted storage gracefully', () => {
    const storage = createMemoryStorage();
    storage.setItem(ACHIEVEMENTS_STORAGE_KEY, '{not-json');
    expect(readUnlockedAchievementIds(storage)).toEqual([]);

    storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(['first_game', 'unknown_id', 42]));
    expect(readUnlockedAchievementIds(storage)).toEqual(['first_game']);
  });
});
