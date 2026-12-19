import { describe, expect, it } from 'vitest';
import {
  canSubmitScoreNow,
  normalizeBlocksPlaced,
  normalizePlayerName,
  normalizeScore,
  validatePlayerName,
  validateScoreSubmission,
  writeScoreSubmissionTimes,
} from './scoreSafety';

describe('score safety helpers', () => {
  it('normalizes player names before leaderboard writes', () => {
    expect(normalizePlayerName('  Hatice Ozates Çok Uzun İsim  ')).toHaveLength(18);
    expect(normalizePlayerName('')).toBe('Player');
    expect(normalizePlayerName('', 'Anonim')).toBe('Anonim');
    expect(normalizePlayerName('Ali\nVeli')).toBe('Ali Veli');
  });

  it('validates player names with localized error keys', () => {
    expect(validatePlayerName('   ')).toEqual({ valid: false, errorKey: 'nameErrorEmpty' });
    expect(validatePlayerName('A'.repeat(19))).toEqual({
      valid: false,
      errorKey: 'nameErrorLength',
    });
    expect(validatePlayerName('  Blokza  ')).toEqual({ valid: true, value: 'Blokza' });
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

  it('rate limits repeated leaderboard submissions and validates full payloads', () => {
    const now = 1_800_000;
    const recent = [now - 10_000, now - 20_000, now - 30_000];
    const older = [now - 70_000, now - 80_000, now - 90_000];

    expect(canSubmitScoreNow(recent, now).allowed).toBe(false);
    expect(canSubmitScoreNow(older, now).allowed).toBe(true);

    expect(
      validateScoreSubmission({
        name: 'Hatice',
        score: 3000,
        blocksPlaced: 42,
        previousSubmissionTimes: recent,
        now,
      }),
    ).toMatchObject({ ok: false, errorKey: 'scoreErrorRateLimit' });

    expect(
      validateScoreSubmission({
        name: 'Hatice',
        score: 3000,
        blocksPlaced: 42,
        previousSubmissionTimes: older,
        now,
      }),
    ).toMatchObject({ ok: true, name: 'Hatice', score: 3000, blocksPlaced: 42 });
  });

  it('swallows storage write exceptions gracefully', () => {
    const failingStorage = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(writeScoreSubmissionTimes(failingStorage, [12345])).toBe(false);
  });
});
