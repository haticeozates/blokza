export const MAX_LEADERBOARD_SCORE = 999_999;
export const MAX_PLAYER_NAME_LENGTH = 18;
export const SCORE_SUBMIT_WINDOW_MS = 60_000;
export const SCORE_SUBMIT_LIMIT = 3;

export const normalizePlayerName = (name: string | null | undefined): string => {
  const normalized = (name || '').trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  return normalized || 'Anonim';
};

export const normalizeScore = (score: number): number | null => {
  if (!Number.isFinite(score) || score <= 0 || score > MAX_LEADERBOARD_SCORE) return null;
  return Math.floor(score);
};

export const normalizeBlocksPlaced = (blocksPlaced: number): number => {
  if (!Number.isFinite(blocksPlaced) || blocksPlaced < 0) return 0;
  return Math.floor(blocksPlaced);
};

export const canSubmitScoreNow = (
  previousSubmissionTimes: number[],
  now = Date.now(),
) => {
  const recentSubmissionTimes = previousSubmissionTimes.filter(
    submittedAt => now - submittedAt < SCORE_SUBMIT_WINDOW_MS,
  );

  return {
    allowed: recentSubmissionTimes.length < SCORE_SUBMIT_LIMIT,
    recentSubmissionTimes,
  };
};

export const readScoreSubmissionTimes = (storage: Pick<Storage, 'getItem'>): number[] => {
  try {
    const parsed = JSON.parse(storage.getItem('bb_score_submit_times') || '[]');
    return Array.isArray(parsed) ? parsed.filter(Number.isFinite) : [];
  } catch {
    return [];
  }
};

export const writeScoreSubmissionTimes = (
  storage: Pick<Storage, 'setItem'>,
  submissionTimes: number[],
) => {
  storage.setItem('bb_score_submit_times', JSON.stringify(submissionTimes));
};
