import { describe, expect, it } from 'vitest';
import { LOCAL_LEADERBOARD_KEY, getRivalLeaderboardEntries, mergeLeaderboardEntries, readLocalLeaderboard, saveLocalLeaderboardEntry } from './localLeaderboard';

const createStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) || null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

describe('local leaderboard', () => {
  it('saves the best score per player name', () => {
    const storage = createStorage();

    saveLocalLeaderboardEntry(storage, 'Hatice', 1200, 60);
    saveLocalLeaderboardEntry(storage, 'Hatice', 900, 80);

    const entries = readLocalLeaderboard(storage);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ name: 'Hatice', score: 1200, blocksPlaced: 80, source: 'local' });
  });

  it('ignores malformed stored rows', () => {
    const storage = createStorage();
    storage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify([{ name: 'A', score: 'bad' }, { name: 'B', score: 10 }]));

    expect(readLocalLeaderboard(storage)).toEqual([
      expect.objectContaining({ name: 'B', score: 10, source: 'local' }),
    ]);
  });

  it('merges global and local rows by best score', () => {
    const merged = mergeLeaderboardEntries(
      [{ name: 'A', score: 100, blocksPlaced: 10, source: 'global' }],
      [{ name: 'A', score: 120, blocksPlaced: 9, source: 'local' }, { name: 'B', score: 80, blocksPlaced: 20, source: 'local' }],
    );

    expect(merged[0].name).toBe('Deniz');
    expect(merged.map(entry => entry.name)).toContain('A');
    expect(merged.map(entry => entry.name)).toContain('B');
    const playerA = merged.find(entry => entry.name === 'A');
    expect(playerA).toMatchObject({ score: 120, blocksPlaced: 10, source: 'local' });
    expect(merged.find(entry => entry.name === 'B')).toMatchObject({ source: 'local' });
  });

  it('creates a compact set of in-game rivals', () => {
    const rivals = getRivalLeaderboardEntries(5000);

    expect(rivals).toHaveLength(6);
    expect(rivals[0].score).toBeGreaterThan(rivals[5].score);
    expect(rivals[0].name).toBe('Deniz');
    expect(rivals.every(rival => rival.source === 'rival')).toBe(true);
  });

  it('uses local and rival rows when global rows are unavailable', () => {
    const merged = mergeLeaderboardEntries(
      [],
      [{ name: 'Hatice', score: 1500, blocksPlaced: 90, source: 'local' }],
    );

    expect(merged[0]).toMatchObject({ name: 'Deniz', source: 'rival' });
    expect(merged.find(entry => entry.name === 'Hatice')).toMatchObject({ source: 'local' });
    expect(merged.some(entry => entry.source === 'global')).toBe(false);
  });
});
