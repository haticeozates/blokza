import { describe, expect, it } from 'vitest';
import {
  DAILY_STREAK_STORAGE_KEY,
  MAX_RECENT_STREAK_DATES,
  isStreakFreezeReady,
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
      lastFreezeWeekKey: null,
      recentDates: [],
    });

    const result = recordDailyPlay('2026-12-20', storage);
    expect(result).toEqual({
      state: {
        currentStreak: 1,
        bestStreak: 1,
        lastPlayedDate: '2026-12-20',
        lastFreezeWeekKey: null,
        recentDates: ['2026-12-20'],
      },
      isNewDay: true,
      bonusAwarded: false,
      freezeSavedStreak: false,
    });
  });

  it('is idempotent when called multiple times on the same calendar day', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-20', storage);

    const repeat = recordDailyPlay('2026-12-20', storage);
    expect(repeat).toEqual({
      state: {
        currentStreak: 1,
        bestStreak: 1,
        lastPlayedDate: '2026-12-20',
        lastFreezeWeekKey: null,
        recentDates: ['2026-12-20'],
      },
      isNewDay: false,
      bonusAwarded: false,
      freezeSavedStreak: false,
    });
  });

  it('increments streak and awards bonus on consecutive days', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-20', storage);

    const day2 = recordDailyPlay('2026-12-21', storage);
    expect(day2).toEqual({
      state: {
        currentStreak: 2,
        bestStreak: 2,
        lastPlayedDate: '2026-12-21',
        lastFreezeWeekKey: null,
        recentDates: ['2026-12-20', '2026-12-21'],
      },
      isNewDay: true,
      bonusAwarded: true,
      freezeSavedStreak: false,
    });

    const day3 = recordDailyPlay('2026-12-22', storage);
    expect(day3).toEqual({
      state: {
        currentStreak: 3,
        bestStreak: 3,
        lastPlayedDate: '2026-12-22',
        lastFreezeWeekKey: null,
        recentDates: ['2026-12-20', '2026-12-21', '2026-12-22'],
      },
      isNewDay: true,
      bonusAwarded: true,
      freezeSavedStreak: false,
    });
  });

  it('automatically applies weekly Streak Freeze when exactly 1 day is missed (diff === 2)', () => {
    const storage = createMemoryStorage();
    // 2026-12-21 is Monday, 2026-12-23 is Wednesday (missed Tuesday Dec 22).
    recordDailyPlay('2026-12-21', storage);
    expect(isStreakFreezeReady(readDailyStreak(storage), '2026-12-23')).toBe(true);

    const saved = recordDailyPlay('2026-12-23', storage);
    expect(saved).toEqual({
      state: {
        currentStreak: 2,
        bestStreak: 2,
        lastPlayedDate: '2026-12-23',
        lastFreezeWeekKey: '2026-12-21',
        recentDates: ['2026-12-21', '2026-12-23'],
      },
      isNewDay: true,
      bonusAwarded: true,
      freezeSavedStreak: true,
    });

    // Freeze is now consumed for the Monday 2026-12-21 week, and resets next Monday 2026-12-28.
    expect(isStreakFreezeReady(saved.state, '2026-12-25')).toBe(false);
    expect(isStreakFreezeReady(saved.state, '2026-12-27')).toBe(false);
    expect(isStreakFreezeReady(saved.state, '2026-12-28')).toBe(true);
  });

  it('resets streak on a second 1-day skip within the same Monday-anchored week', () => {
    const storage = createMemoryStorage();
    // Week of Monday 2026-12-21:
    // Mon Dec 21 -> Wed Dec 23 (freeze used) -> Fri Dec 25 (freeze already spent -> resets!)
    recordDailyPlay('2026-12-21', storage);
    const saved = recordDailyPlay('2026-12-23', storage);
    expect(saved.freezeSavedStreak).toBe(true);
    expect(saved.state.currentStreak).toBe(2);

    const secondSkip = recordDailyPlay('2026-12-25', storage);
    expect(secondSkip).toEqual({
      state: {
        currentStreak: 1,
        bestStreak: 2,
        lastPlayedDate: '2026-12-25',
        lastFreezeWeekKey: '2026-12-21',
        recentDates: ['2026-12-21', '2026-12-23', '2026-12-25'],
      },
      isNewDay: true,
      bonusAwarded: false,
      freezeSavedStreak: false,
    });
  });

  it('re-arms Streak Freeze on the following Monday week', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-21', storage);
    recordDailyPlay('2026-12-23', storage); // consumes freeze for week 2026-12-21
    recordDailyPlay('2026-12-24', storage);
    recordDailyPlay('2026-12-25', storage);
    recordDailyPlay('2026-12-26', storage);
    recordDailyPlay('2026-12-27', storage); // Sunday Dec 27 -> streak 6

    // Skip Monday Dec 28, return Tuesday Dec 29 (new Monday week 2026-12-28).
    const nextWeekSave = recordDailyPlay('2026-12-29', storage);
    expect(nextWeekSave.freezeSavedStreak).toBe(true);
    expect(nextWeekSave.bonusAwarded).toBe(true);
    expect(nextWeekSave.state.currentStreak).toBe(7);
    expect(nextWeekSave.state.lastFreezeWeekKey).toBe('2026-12-28');
  });

  it('resets currentStreak to 1 when skipping 2+ days even if freeze is ready', () => {
    const storage = createMemoryStorage();
    recordDailyPlay('2026-12-20', storage);
    recordDailyPlay('2026-12-21', storage);
    recordDailyPlay('2026-12-22', storage);

    const broken = recordDailyPlay('2026-12-25', storage);
    expect(broken).toEqual({
      state: {
        currentStreak: 1,
        bestStreak: 3,
        lastPlayedDate: '2026-12-25',
        lastFreezeWeekKey: null,
        recentDates: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-25'],
      },
      isNewDay: true,
      bonusAwarded: false,
      freezeSavedStreak: false,
    });
  });

  it('maintains backwards compatibility with legacy stored JSON lacking new fields', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      DAILY_STREAK_STORAGE_KEY,
      JSON.stringify({ currentStreak: 2, bestStreak: 4, lastPlayedDate: '2026-12-20' }),
    );

    expect(readDailyStreak(storage)).toEqual({
      currentStreak: 2,
      bestStreak: 4,
      lastPlayedDate: '2026-12-20',
      lastFreezeWeekKey: null,
      recentDates: ['2026-12-20'],
    });
  });

  it('caps recentDates at MAX_RECENT_STREAK_DATES (14) sorted ascending and deduplicated', () => {
    const storage = createMemoryStorage();
    for (let day = 1; day <= 18; day++) {
      const dateKey = `2026-12-${String(day).padStart(2, '0')}`;
      recordDailyPlay(dateKey, storage);
    }

    const state = readDailyStreak(storage);
    expect(state.recentDates).toHaveLength(MAX_RECENT_STREAK_DATES);
    expect(state.recentDates[0]).toBe('2026-12-05');
    expect(state.recentDates[state.recentDates.length - 1]).toBe('2026-12-18');
  });

  it('recovers gracefully from corrupt storage JSON', () => {
    const storage = createMemoryStorage();
    storage.setItem(DAILY_STREAK_STORAGE_KEY, '{corrupt');
    expect(readDailyStreak(storage)).toEqual({
      currentStreak: 0,
      bestStreak: 0,
      lastPlayedDate: null,
      lastFreezeWeekKey: null,
      recentDates: [],
    });
  });
});
