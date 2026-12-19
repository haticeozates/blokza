import { describe, expect, it } from 'vitest';
import {
  LOCAL_LEADERBOARD_KEY,
  getRivalLeaderboardEntries,
  mergeLeaderboardEntries,
  readLocalLeaderboard,
  saveLocalLeaderboardEntry,
} from './localLeaderboard';

const createStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

describe('local leaderboard', () => {
  it('saves the best score per stable local player entry even after rename', () => {
    const storage = createStorage();

    saveLocalLeaderboardEntry(storage, 'Hatice', 1200, 60);
    saveLocalLeaderboardEntry(storage, 'Hatice', 900, 80);
    saveLocalLeaderboardEntry(storage, 'HaticePro', 1500, 95);

    const entries = readLocalLeaderboard(storage);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      name: 'HaticePro',
      score: 1500,
      blocksPlaced: 95,
      source: 'local',
    });
  });

  it('ignores malformed stored rows', () => {
    const storage = createStorage();
    storage.setItem(
      LOCAL_LEADERBOARD_KEY,
      JSON.stringify([
        { name: 'A', score: 'bad' },
        { name: 'B', score: 10 },
      ]),
    );

    expect(readLocalLeaderboard(storage)).toEqual([
      expect.objectContaining({ name: 'B', score: 10, source: 'local' }),
    ]);
  });

  it('merges entries sharing a stable id by best score and blocksPlaced', () => {
    const merged = mergeLeaderboardEntries(
      [{ id: 'player-a', name: 'A', score: 100, blocksPlaced: 10, source: 'global' }],
      [
        { id: 'player-a', name: 'A', score: 120, blocksPlaced: 9, source: 'local' },
        { id: 'player-b', name: 'B', score: 80, blocksPlaced: 20, source: 'local' },
      ],
    );

    expect(merged[0].name).toBe('Deniz');
    const playerA = merged.find((entry) => entry.id === 'player-a');
    expect(playerA).toMatchObject({ score: 120, blocksPlaced: 10, source: 'local' });
    expect(merged.find((entry) => entry.id === 'player-b')).toMatchObject({ source: 'local' });
  });

  it('never collides a real player named Deniz with the synthetic rival Deniz', () => {
    const merged = mergeLeaderboardEntries(
      [],
      [{ id: 'local-player', name: 'Deniz', score: 4200, blocksPlaced: 150, source: 'local' }],
    );

    const denizRows = merged.filter((entry) => entry.name === 'Deniz');
    expect(denizRows).toHaveLength(2);
    expect(denizRows.some((entry) => entry.source === 'local' && entry.score === 4200)).toBe(true);
    expect(denizRows.some((entry) => entry.source === 'rival' && entry.id === 'rival-1')).toBe(
      true,
    );
  });

  it('creates a compact set of in-game rivals', () => {
    const rivals = getRivalLeaderboardEntries(5000);

    expect(rivals).toHaveLength(6);
    expect(rivals[0].score).toBeGreaterThan(rivals[5].score);
    expect(rivals[0].name).toBe('Deniz');
    expect(rivals.every((rival) => rival.source === 'rival')).toBe(true);
  });

  it('uses local and rival rows when global rows are unavailable', () => {
    const merged = mergeLeaderboardEntries(
      [],
      [{ id: 'local-player', name: 'Hatice', score: 1500, blocksPlaced: 90, source: 'local' }],
    );

    expect(merged[0]).toMatchObject({ name: 'Deniz', source: 'rival' });
    expect(merged.find((entry) => entry.name === 'Hatice')).toMatchObject({ source: 'local' });
    expect(merged.some((entry) => entry.source === 'global')).toBe(false);
  });
});
