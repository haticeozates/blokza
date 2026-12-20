import type { Language } from './i18n';
import { MAX_LEADERBOARD_SCORE } from './scoreSafety';
import { safeStorage } from './storage';

/** Storage key prefix for per-day best scores (`bb_daily_best_YYYY-MM-DD`). */
export const DAILY_BEST_STORAGE_PREFIX = 'bb_daily_best_';

/** Minimal storage interface accepted by daily challenge helpers. */
export type DailyChallengeStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Parameters for building a shareable daily challenge result card. */
export interface DailyShareParams {
  /** Calendar date key (`YYYY-MM-DD`). */
  dateKey: string;
  /** Final achieved score for the daily run. */
  score: number;
  /** Highest combo multiplier reached during the run. */
  bestCombo: number;
  /** Total rows/columns cleared during the run. */
  linesCleared: number;
  /** Active UI locale. */
  lang: Language;
}

/**
 * Derives a deterministic positive 31-bit integer seed from a local calendar
 * date key (`YYYY-MM-DD`) using FNV-1a hashing so every player shares the exact
 * same piece sequence on a given day.
 *
 * @param dateKey - Local date key (`YYYY-MM-DD`).
 * @returns Deterministic positive integer seed in `[1, 2_147_483_647]`.
 */
export const getDailyChallengeSeed = (dateKey: string): number => {
  const input = `blokza-daily:${dateKey.trim()}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 0) % 2_147_483_646) + 1;
};

/**
 * Safely reads the player's best score recorded for a specific Daily Board date.
 *
 * @param dateKey - Local date key (`YYYY-MM-DD`).
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Best integer score in `[0, MAX_LEADERBOARD_SCORE]`, or `0` if none.
 */
export const readDailyBestScore = (
  dateKey: string,
  storage: DailyChallengeStorage = safeStorage,
): number => {
  try {
    const raw = storage.getItem(`${DAILY_BEST_STORAGE_PREFIX}${dateKey}`);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(MAX_LEADERBOARD_SCORE, parsed);
  } catch {
    return 0;
  }
};

/**
 * Updates the player's best Daily Board score for `dateKey` if `score` beats
 * the existing record.
 *
 * @param dateKey - Local date key (`YYYY-MM-DD`).
 * @param score - Candidate achieved score.
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Resulting best score for `dateKey`.
 */
export const saveDailyBestScore = (
  dateKey: string,
  score: number,
  storage: DailyChallengeStorage = safeStorage,
): number => {
  const existing = readDailyBestScore(dateKey, storage);
  const safeScore =
    Number.isFinite(score) && score > 0
      ? Math.min(MAX_LEADERBOARD_SCORE, Math.floor(score))
      : 0;
  const nextBest = Math.max(existing, safeScore);

  if (nextBest > existing) {
    try {
      storage.setItem(`${DAILY_BEST_STORAGE_PREFIX}${dateKey}`, String(nextBest));
    } catch {
      // Ignore storage quota/security errors and still return computed best.
    }
  }

  return nextBest;
};

/**
 * Formats a concise Wordle-style shareable text summary for a Daily Board run
 * in Turkish or English.
 *
 * @param params - Daily run metrics and locale.
 * @returns Multi-line shareable result string.
 */
export const formatDailyShareText = ({
  dateKey,
  score,
  bestCombo,
  linesCleared,
  lang,
}: DailyShareParams): string => {
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const safeCombo = Number.isFinite(bestCombo) ? Math.max(0, Math.floor(bestCombo)) : 0;
  const safeLines = Number.isFinite(linesCleared) ? Math.max(0, Math.floor(linesCleared)) : 0;
  const formattedScore = safeScore.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');

  const header =
    lang === 'tr'
      ? `BLOKZA · Günün Tahtası (${dateKey})`
      : `BLOKZA · Daily Board (${dateKey})`;
  const statsLine =
    lang === 'tr'
      ? `Skor: ${formattedScore} | Kombo: x${safeCombo} | Satır: ${safeLines}`
      : `Score: ${formattedScore} | Combo: x${safeCombo} | Lines: ${safeLines}`;

  const extraBlocks = `${safeScore >= 2500 ? '🟧' : ''}${safeCombo >= 3 ? '🔥' : ''}`;
  return `${header}\n${statsLine}\n🟦🟪🟨🟩${extraBlocks}`;
};
