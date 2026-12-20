import { describe, expect, it } from 'vitest';
import {
  formatBlitzShareText,
  formatDailyShareText,
  getDailyChallengeSeed,
  readDailyBestScore,
  readDailyHistory,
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

  it('builds chronological daily history combining daily best scores and recentDates', () => {
    const storage = createMemoryStorage();
    saveDailyBestScore('2026-12-16', 1420, storage);
    saveDailyBestScore('2026-12-20', 3100, storage);

    const history = readDailyHistory('2026-12-20', 7, storage, ['2026-12-18']);
    expect(history).toEqual([
      { dateKey: '2026-12-14', score: 0, played: false, isToday: false },
      { dateKey: '2026-12-15', score: 0, played: false, isToday: false },
      { dateKey: '2026-12-16', score: 1420, played: true, isToday: false },
      { dateKey: '2026-12-17', score: 0, played: false, isToday: false },
      { dateKey: '2026-12-18', score: 0, played: true, isToday: false },
      { dateKey: '2026-12-19', score: 0, played: false, isToday: false },
      { dateKey: '2026-12-20', score: 3100, played: true, isToday: true },
    ]);

    expect(readDailyHistory('not-a-date', 7, storage)).toEqual([]);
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

  it('formats 60s Blitz Wordle-style share text in TR and EN', () => {
    const trText = formatBlitzShareText({
      score: 2800,
      bestCombo: 5,
      linesCleared: 14,
      lang: 'tr',
    });
    expect(trText).toContain('BLOKZA · 60sn Yıldırım');
    expect(trText).toContain('Kombo: x5');
    expect(trText).toContain('Satır: 14');
    expect(trText).toContain('⚡🟦🟪🟨🟩🟧🔥');

    const enText = formatBlitzShareText({
      score: 1250,
      bestCombo: 2,
      linesCleared: 6,
      lang: 'en',
    });
    expect(enText).toContain('BLOKZA · 60s Blitz');
    expect(enText).toContain('Score: 1,250');
    expect(enText).toContain('Combo: x2');
    expect(enText).toContain('Lines: 6');
    expect(enText).toContain('⚡🟦🟪🟨🟩');
    expect(enText).not.toContain('🔥');
  });
});
