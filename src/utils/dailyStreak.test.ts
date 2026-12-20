import { describe, expect, it } from 'vitest';
import {
  DAILY_STREAK_STORAGE_KEY,
  readDailyStreak,
  recordDailyPlay,
} from './dailyStreak';

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

describe('dailyStreak helpers', () => {
  it('starts at streak 1 on first play without awarding a return bonus', () => {
    const storage = createMemoryStorage();
    expect(readDailyStreak(storage)).toEqual({
      currentStreak: 0,
      bestStreak: 0,
      lastPlayedDate: null,
    });

    const result = recordDailyPlay('2026-12-20', storage);
    expect(result).toEqual({
      state: { currentStreak: 1, bestStreak: 1, lastPlayedDate: '2026-12-20' },
      isNewDay: true,
      bonusAwarded: false,
    });
  });

  it('is idempotent when called multiple times on the same calendar day', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-20', storage);

    const repeat = recordDailyPlay('2026-12-20', storage);
    expect(repeat).toEqual({
      state: { currentStreak: 1, bestStreak: 1, lastPlayedDate: '2026-12-20' },
      isNewDay: false,
      bonusAwarded: false,
    });
  });

  it('increments streak and awards bonus on consecutive days', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-20', storage);

    const day2 = recordDailyPlay('2026-12-21', storage);
    expect(day2).toEqual({
      state: { currentStreak: 2, bestStreak: 2, lastPlayedDate: '2026-12-21' },
      isNewDay: true,
      bonusAwarded: true,
    });

    const day3 = recordDailyPlay('2026-12-22', storage);
    expect(day3).toEqual({
      state: { currentStreak: 3, bestStreak: 3, lastPlayedDate: '2026-12-22' },
      isNewDay: true,
      bonusAwarded: true,
    });
  });

  it('resets currentStreak to 1 when skipping 2+ days while retaining bestStreak', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-20', storage);
    recordDailyPlay('2026-12-21', storage);
    recordDailyPlay('2026-12-22', storage);

    const broken = recordDailyPlay('2026-12-25', storage);
    expect(broken).toEqual({
      state: { currentStreak: 1, bestStreak: 3, lastPlayedDate: '2026-12-25' },
      isNewDay: true,
      bonusAwarded: false,
    });
  });

  it('recovers gracefully from corrupt storage JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem(DAILY_STREAK_STORAGE_KEY, '{corrupt');
    expect(readDailyStreak(storage)).toEqual({
      currentStreak: 0,
      bestStreak: 0,
      lastPlayedDate: null,
    });
  });
});
