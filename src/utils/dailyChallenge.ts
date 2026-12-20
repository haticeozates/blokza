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

/** Parameters for building a shareable 60-second Blitz result card. */
export interface BlitzShareParams {
  /** Final achieved score during the 60s Blitz run. */
  score: number;
  /** Highest combo multiplier reached during the run. */
  bestCombo: number;
  /** Total rows/columns cleared during the run. */
  linesCleared: number;
  /** Active UI locale. */
  lang: Language;
}

/** Single day snapshot in the chronological daily play history strip. */
export interface DailyHistoryEntry {
  /** Calendar date key (`YYYY-MM-DD`). */
  dateKey: string;
  /** Best Daily Board score recorded on this day (`0` if none). */
  score: number;
  /** `true` if the player scored > 0 on the Daily Board or played any mode on this day. */
  played: boolean;
  /** `true` for the active `todayKey` entry. */
  isToday: boolean;
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parseDateKeyUtcMs(dateKey: string): number | null {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

function formatUtcDateKey(utcMs: number): string {
  const date = new Date(utcMs);
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const day = `${date.getUTCDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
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
 * Builds an ordered chronological array (oldest → `todayKey`) of the last `days`
 * daily play entries by combining stored `bb_daily_best_<dateKey>` records with
 * optional `recentDates` from `dailyStreak`.
 *
 * @param todayKey - Active local calendar date (`YYYY-MM-DD`).
 * @param days - Number of trailing days to return (clamped to `[1, 30]`, defaults to `7`).
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @param recentDates - Optional list of played `YYYY-MM-DD` keys from streak state.
 * @returns Chronological array of `DailyHistoryEntry` objects.
 */
export const readDailyHistory = (
  todayKey: string,
  days = 7,
  storage: DailyChallengeStorage = safeStorage,
  recentDates: readonly string[] = [],
): DailyHistoryEntry[] => {
  const todayUtcMs = parseDateKeyUtcMs(todayKey);
  if (todayUtcMs === null) return [];

  const safeDays = Number.isFinite(days) ? Math.min(30, Math.max(1, Math.floor(days))) : 7;
  const playedSet = new Set(recentDates);
  const entries: DailyHistoryEntry[] = [];

  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const dateKey = formatUtcDateKey(todayUtcMs - offset * MS_PER_DAY);
    const score = readDailyBestScore(dateKey, storage);
    entries.push({
      dateKey,
      score,
      played: score > 0 || playedSet.has(dateKey),
      isToday: offset === 0,
    });
  }

  return entries;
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

/**
 * Formats a concise Wordle-style shareable text summary for a 60-second Blitz
 * mode run in Turkish or English.
 *
 * @param params - Blitz run metrics and locale.
 * @returns Multi-line shareable result string.
 */
export const formatBlitzShareText = ({
  score,
  bestCombo,
  linesCleared,
  lang,
}: BlitzShareParams): string => {
  const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const safeCombo = Number.isFinite(bestCombo) ? Math.max(0, Math.floor(bestCombo)) : 0;
  const safeLines = Number.isFinite(linesCleared) ? Math.max(0, Math.floor(linesCleared)) : 0;
  const formattedScore = safeScore.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');

  const header = lang === 'tr' ? 'BLOKZA · 60sn Yıldırım' : 'BLOKZA · 60s Blitz';
  const statsLine =
    lang === 'tr'
      ? `Skor: ${formattedScore} | Kombo: x${safeCombo} | Satır: ${safeLines}`
      : `Score: ${formattedScore} | Combo: x${safeCombo} | Lines: ${safeLines}`;

  const extraBlocks = `${safeScore >= 2500 ? '🟧' : ''}${safeCombo >= 3 ? '🔥' : ''}`;
  return `${header}\n${statsLine}\n⚡🟦🟪🟨🟩${extraBlocks}`;
};
