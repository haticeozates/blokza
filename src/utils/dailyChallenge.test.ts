import { describe, expect, it } from 'vitest';
import {
  formatDailyShareText,
  getDailyChallengeSeed,
  readDailyBestScore,
  saveDailyBestScore,
} from './dailyChallenge';

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

describe('dailyChallenge helpers', () => {
  it('generates deterministic positive integer seeds per calendar date', () => {
    const seedA = getDailyChallengeSeed('2026-12-20');
    const seedB = getDailyChallengeSeed('2026-12-20');
    const seedNextDay = getDailyChallengeSeed('2026-12-21');

    expect(Number.isInteger(seedA)).toBe(true);
    expect(seedA).toBeGreaterThan(0);
    expect(seedA).toBe(seedB);
    expect(seedA).not.toBe(seedNextDay);
  });

  it('persists only the highest daily best score per date', () => {
    const storage = createMemoryStorage();
    expect(readDailyBestScore('2026-12-20', storage)).toBe(0);

    expect(saveDailyBestScore('2026-12-20', 1850, storage)).toBe(1850);
    expect(saveDailyBestScore('2026-12-20', 1200, storage)).toBe(1850);
    expect(saveDailyBestScore('2026-12-20', 2900, storage)).toBe(2900);
    expect(readDailyBestScore('2026-12-20', storage)).toBe(2900);
    expect(readDailyBestScore('2026-12-21', storage)).toBe(0);
  });

  it('formats crisp Wordle-style share text in TR and EN', () => {
    const trText = formatDailyShareText({
      dateKey: '2026-12-20',
      score: 2450,
      bestCombo: 4,
      linesCleared: 12,
      lang: 'tr',
    });
    expect(trText).toContain('BLOKZA · Günün Tahtası (2026-12-20)');
    expect(trText).toContain('Kombo: x4');
    expect(trText).toContain('Satır: 12');
    expect(trText).toContain('🟦🟪🟨🟩');

    const enText = formatDailyShareText({
      dateKey: '2026-12-20',
      score: 2450,
      bestCombo: 4,
      linesCleared: 12,
      lang: 'en',
    });
    expect(enText).toContain('BLOKZA · Daily Board (2026-12-20)');
    expect(enText).toContain('Score: 2,450');
    expect(enText).toContain('Combo: x4');
    expect(enText).toContain('Lines: 12');
    expect(enText).toContain('🟦🟪🟨🟩');
  });
});
