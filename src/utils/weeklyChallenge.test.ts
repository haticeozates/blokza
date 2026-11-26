import { describe, expect, it } from 'vitest';
import {
  createEmptyWeeklyStats,
  deserializeWeeklyStats,
  getWeekKey,
  getWeeklyChallenge,
  getWeeklyChallengeProgress,
} from './weeklyChallenge';

describe('weekly challenge', () => {
  it('uses the local Monday as the weekly key', () => {
    expect(getWeekKey(new Date(2026, 5, 30))).toBe('2026-06-29');
    expect(getWeekKey(new Date(2026, 6, 5))).toBe('2026-06-29');
  });

  it('returns stable progress for the selected challenge metric', () => {
    const challenge = getWeeklyChallenge('2026-06-29');
    const stats = {
      ...createEmptyWeeklyStats(),
      [challenge.metric]: challenge.goal,
    };

    expect(getWeeklyChallengeProgress(challenge, stats)).toEqual({
      current: challenge.goal,
      percent: 100,
      completed: true,
    });
  });

  it('safely deserializes stored stats', () => {
    expect(deserializeWeeklyStats('bad-json')).toEqual(createEmptyWeeklyStats());
    expect(deserializeWeeklyStats(JSON.stringify({ scoreTotal: 12.9, linesCleared: -2, gamesPlayed: 3 }))).toEqual({
      scoreTotal: 12,
      linesCleared: 0,
      gamesPlayed: 3,
    });
  });
});
