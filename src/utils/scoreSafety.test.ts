import { describe, expect, it } from 'vitest';
import { canSubmitScoreNow, normalizeBlocksPlaced, normalizePlayerName, normalizeScore } from './scoreSafety';

describe('score safety helpers', () => {
  it('normalizes player names before leaderboard writes', () => {
    expect(normalizePlayerName('  Hatice Ozates Çok Uzun İsim  ')).toHaveLength(18);
    expect(normalizePlayerName('')).toBe('Anonim');
  });

  it('rejects invalid or unrealistic scores', () => {
    expect(normalizeScore(2500)).toBe(2500);
    expect(normalizeScore(Number.NaN)).toBeNull();
    expect(normalizeScore(0)).toBeNull();
    expect(normalizeScore(1_000_000)).toBeNull();
  });

  it('normalizes placed block counts for leaderboard badges', () => {
    expect(normalizeBlocksPlaced(500.8)).toBe(500);
    expect(normalizeBlocksPlaced(Number.NaN)).toBe(0);
    expect(normalizeBlocksPlaced(-12)).toBe(0);
  });

  it('rate limits repeated leaderboard submissions', () => {
    const now = 1_800_000;
    const recent = [now - 10_000, now - 20_000, now - 30_000];
    const older = [now - 70_000, now - 80_000, now - 90_000];

    expect(canSubmitScoreNow(recent, now).allowed).toBe(false);
    expect(canSubmitScoreNow(older, now).allowed).toBe(true);
  });
});
