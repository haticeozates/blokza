import { safeStorage } from './storage';

/** Maximum accepted leaderboard score (guardrail against corrupted/forged values). */
export const MAX_LEADERBOARD_SCORE = 999_999;

/** Maximum allowed player display name length (matches `firestore.rules`). */
export const MAX_PLAYER_NAME_LENGTH = 18;

/** Sliding window length (ms) for client-side score submission rate limiting. */
export const SCORE_SUBMIT_WINDOW_MS = 60_000;

/** Maximum score submissions permitted within `SCORE_SUBMIT_WINDOW_MS`. */
export const SCORE_SUBMIT_LIMIT = 3;

const SCORE_SUBMIT_TIMES_KEY = 'bb_score_submit_times';

/** Minimal storage interface accepted by score safety helpers. */
export type ScoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Localized i18n error key returned when player name validation fails. */
export type PlayerNameErrorKey = 'nameErrorEmpty' | 'nameErrorLength';

/** Localized i18n error key returned when score submission validation fails. */
export type ScoreValidationErrorKey =
  | 'scoreErrorInvalid'
  | 'scoreErrorRateLimit'
  | 'scoreErrorNameInvalid';

/**
 * Result of validating an editable player display name.
 */
export type PlayerNameValidationResult =
  | { valid: true; value: string }
  | { valid: false; errorKey: PlayerNameErrorKey };

/**
 * Result of validating a score submission payload against bounds and rate limits.
 */
export type ScoreSubmissionValidationResult =
  | {
      ok: true;
      name: string;
      score: number;
      blocksPlaced: number;
      recentSubmissionTimes: number[];
    }
  | {
      ok: false;
      errorKey: ScoreValidationErrorKey;
      recentSubmissionTimes: number[];
    };

/**
 * Sanitizes a raw display name by removing line breaks, trimming whitespace,
 * and clamping length to `MAX_PLAYER_NAME_LENGTH`.
 *
 * @param name - Raw candidate player name.
 * @param fallback - Value used when the sanitized result is empty.
 * @returns Safe non-empty display name.
 */
export const normalizePlayerName = (
  name: string | null | undefined,
  fallback = 'Player',
): string => {
  const normalized = (name ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NAME_LENGTH);
  return normalized || fallback;
};

/**
 * Validates a user-entered player name and returns a localized i18n error key
 * on failure rather than a hardcoded language string.
 *
 * @param rawName - Draft display name entered by the user.
 * @returns Validation outcome containing the cleaned name or an `i18n` error key.
 */
export const validatePlayerName = (
  rawName: string | null | undefined,
): PlayerNameValidationResult => {
  const cleaned = (rawName ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (!cleaned) {
    return { valid: false, errorKey: 'nameErrorEmpty' };
  }
  if (cleaned.length > MAX_PLAYER_NAME_LENGTH) {
    return { valid: false, errorKey: 'nameErrorLength' };
  }
  return { valid: true, value: cleaned };
};

/**
 * Validates and floors a candidate game score. Returns `null` if the score is
 * non-finite, non-positive, or exceeds `MAX_LEADERBOARD_SCORE`.
 *
 * @param score - Candidate score value.
 * @returns Floored integer score or `null` when invalid.
 */
export const normalizeScore = (score: number): number | null => {
  if (!Number.isFinite(score) || score <= 0 || score > MAX_LEADERBOARD_SCORE) return null;
  return Math.floor(score);
};

/**
 * Normalizes a placed-block count into a non-negative integer.
 *
 * @param blocksPlaced - Candidate cumulative blocks count.
 * @returns Non-negative integer block count.
 */
export const normalizeBlocksPlaced = (blocksPlaced: number): number => {
  if (!Number.isFinite(blocksPlaced) || blocksPlaced < 0) return 0;
  return Math.floor(blocksPlaced);
};

/**
 * Checks whether another score submission is allowed within the rolling rate-limit window.
 *
 * @param previousSubmissionTimes - Prior submission epoch millisecond timestamps.
 * @param now - Current epoch timestamp in milliseconds.
 * @returns Permission flag and pruned list of active window timestamps.
 */
export const canSubmitScoreNow = (previousSubmissionTimes: number[], now = Date.now()) => {
  const recentSubmissionTimes = previousSubmissionTimes.filter(
    (submittedAt) => Number.isFinite(submittedAt) && now - submittedAt < SCORE_SUBMIT_WINDOW_MS,
  );

  return {
    allowed: recentSubmissionTimes.length < SCORE_SUBMIT_LIMIT,
    recentSubmissionTimes,
  };
};

/**
 * Validates a full score submission (name, score bounds, blocksPlaced, and rate limit),
 * returning an `i18n` error key on rejection.
 *
 * @param params - Submission candidate and rate-limit state.
 * @returns Sanitized submission payload or an error key.
 */
export const validateScoreSubmission = (params: {
  name: string | null | undefined;
  score: number;
  blocksPlaced: number;
  previousSubmissionTimes: number[];
  now?: number;
}): ScoreSubmissionValidationResult => {
  const rateCheck = canSubmitScoreNow(params.previousSubmissionTimes, params.now);
  if (!rateCheck.allowed) {
    return {
      ok: false,
      errorKey: 'scoreErrorRateLimit',
      recentSubmissionTimes: rateCheck.recentSubmissionTimes,
    };
  }

  const normalizedScore = normalizeScore(params.score);
  if (normalizedScore === null) {
    return {
      ok: false,
      errorKey: 'scoreErrorInvalid',
      recentSubmissionTimes: rateCheck.recentSubmissionTimes,
    };
  }

  const nameResult = validatePlayerName(params.name);
  if (!nameResult.valid) {
    return {
      ok: false,
      errorKey: 'scoreErrorNameInvalid',
      recentSubmissionTimes: rateCheck.recentSubmissionTimes,
    };
  }

  return {
    ok: true,
    name: nameResult.value,
    score: normalizedScore,
    blocksPlaced: normalizeBlocksPlaced(params.blocksPlaced),
    recentSubmissionTimes: rateCheck.recentSubmissionTimes,
  };
};

/**
 * Safely reads recent score submission timestamps from storage.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Array of finite epoch timestamps.
 */
export const readScoreSubmissionTimes = (
  storage: Pick<Storage, 'getItem'> = safeStorage,
): number[] => {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(SCORE_SUBMIT_TIMES_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      : [];
  } catch {
    return [];
  }
};

/**
 * Safely persists score submission timestamps to storage without throwing.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @param submissionTimes - Active submission timestamps to store.
 * @returns `true` if persisted successfully, `false` on storage error.
 */
export const writeScoreSubmissionTimes = (
  storage: Pick<Storage, 'setItem'>,
  submissionTimes: number[],
): boolean => {
  try {
    storage.setItem(SCORE_SUBMIT_TIMES_KEY, JSON.stringify(submissionTimes));
    return true;
  } catch {
    return false;
  }
};
