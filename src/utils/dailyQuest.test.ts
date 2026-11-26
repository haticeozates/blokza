import { describe, expect, it } from 'vitest';
import { getDailyQuest, getDailyQuestProgress, getLocalDateKey } from './dailyQuest';

describe('daily quest helpers', () => {
  it('creates a stable local date key', () => {
    expect(getLocalDateKey(new Date('2026-06-28T08:30:00'))).toBe('2026-06-28');
  });

  it('returns a deterministic quest for a given day', () => {
    const quest = getDailyQuest('2026-06-28');
    const sameDayQuest = getDailyQuest('2026-06-28');

    expect(quest.id).toBe(sameDayQuest.id);
    expect(quest.id).toContain('2026-06-28');
    expect(quest.goal).toBeGreaterThan(0);
    expect(quest.title.tr.length).toBeGreaterThan(0);
  });

  it('tracks progress against the active quest metric', () => {
    const quest = getDailyQuest('2026-06-28');
    const progress = getDailyQuestProgress(quest, {
      bestScore: 420,
      linesCleared: 2,
      blocksPlaced: 9,
    });

    expect(progress.current).toBeGreaterThanOrEqual(0);
    expect(progress.percent).toBeGreaterThanOrEqual(0);
    expect(progress.percent).toBeLessThanOrEqual(100);
    expect(typeof progress.completed).toBe('boolean');
  });
});
