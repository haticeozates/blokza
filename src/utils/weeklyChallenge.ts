/** Tracked metric identifier for weekly challenges. */
export type WeeklyChallengeMetric = 'scoreTotal' | 'linesCleared' | 'gamesPlayed';

/** Bilingual text pair used by weekly challenge descriptors. */
export type LocalizedString = { tr: string; en: string };

/** Reward bundle granted upon claiming a completed weekly challenge. */
export type WeeklyReward = {
  /** Bonus XP awarded. */
  xp: number;
  /** Bonus rotate power-up charges awarded. */
  rotate: number;
  /** Bonus replace/trash power-up charges awarded. */
  trash: number;
};

/** Deterministic weekly challenge definition anchored to a Monday date key. */
export type WeeklyChallenge = {
  /** Stable identifier combining metric and Monday week key (`YYYY-MM-DD`). */
  id: string;
  /** Localized challenge title. */
  title: LocalizedString;
  /** Localized challenge description. */
  description: LocalizedString;
  /** Metric evaluated against `goal`. */
  metric: WeeklyChallengeMetric;
  /** Target value needed to complete the challenge. */
  goal: number;
  /** Structured reward bundle. */
  reward: WeeklyReward;
  /** Localized compact reward label. */
  rewardLabel: LocalizedString;
};

/** Persisted per-week player statistics. */
export type WeeklyChallengeStats = {
  /** Cumulative score across finished games this week. */
  scoreTotal: number;
  /** Cumulative lines cleared this week. */
  linesCleared: number;
  /** Total completed games this week. */
  gamesPlayed: number;
};

/** Computed weekly challenge completion progress. */
export type WeeklyChallengeProgress = {
  /** Current normalized metric value. */
  current: number;
  /** Completion percentage clamped to `[0, 100]`. */
  percent: number;
  /** Whether `current >= challenge.goal`. */
  completed: boolean;
};

const WEEKLY_POOL: Array<Omit<WeeklyChallenge, 'id'>> = [
  {
    title: { tr: 'Haftalık Seri', en: 'Weekly Run' },
    description: {
      tr: 'Bu hafta toplam 25.000 skor topla.',
      en: 'Score 25,000 total points this week.',
    },
    metric: 'scoreTotal',
    goal: 25000,
    reward: { xp: 500, rotate: 2, trash: 2 },
    rewardLabel: { tr: '+500 XP, +2 döndür, +2 sil', en: '+500 XP, +2 rotate, +2 clear' },
  },
  {
    title: { tr: 'Tahta Kırıcı', en: 'Board Breaker' },
    description: {
      tr: 'Bu hafta 25 satır veya sütun patlat.',
      en: 'Clear 25 rows or columns this week.',
    },
    metric: 'linesCleared',
    goal: 25,
    reward: { xp: 500, rotate: 2, trash: 2 },
    rewardLabel: { tr: '+500 XP, +2 döndür, +2 sil', en: '+500 XP, +2 rotate, +2 clear' },
  },
  {
    title: { tr: 'Geri Dönüş', en: 'Comeback' },
    description: { tr: 'Bu hafta 8 oyun tamamla.', en: 'Finish 8 games this week.' },
    metric: 'gamesPlayed',
    goal: 8,
    reward: { xp: 500, rotate: 2, trash: 2 },
    rewardLabel: { tr: '+500 XP, +2 döndür, +2 sil', en: '+500 XP, +2 rotate, +2 clear' },
  },
];

const hashKey = (key: string): number =>
  key.split('').reduce((total, char) => total + char.charCodeAt(0), 0);

/**
 * Computes the local Monday date key (`YYYY-MM-DD`) representing the ISO-style
 * week containing `date`. Falls back to today if `date` is invalid.
 *
 * @param date - Reference date (defaults to `new Date()`).
 * @returns Monday date string in `YYYY-MM-DD` format.
 */
export const getWeekKey = (date = new Date()): string => {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const day = safeDate.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(safeDate);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(safeDate.getDate() + diffToMonday);
  const year = monday.getFullYear();
  const month = `${monday.getMonth() + 1}`.padStart(2, '0');
  const dayOfMonth = `${monday.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${dayOfMonth}`;
};

/**
 * Deterministically selects the weekly challenge for a given Monday week key.
 *
 * @param weekKey - Monday date string (`YYYY-MM-DD`).
 * @returns Active `WeeklyChallenge` with a week-scoped `id`.
 */
export const getWeeklyChallenge = (weekKey = getWeekKey()): WeeklyChallenge => {
  const challenge = WEEKLY_POOL[hashKey(weekKey) % WEEKLY_POOL.length];
  return {
    ...challenge,
    id: `weekly-${challenge.metric}-${weekKey}`,
  };
};

/**
 * Creates a zeroed `WeeklyChallengeStats` object for a fresh week.
 *
 * @returns Empty `WeeklyChallengeStats`.
 */
export const createEmptyWeeklyStats = (): WeeklyChallengeStats => ({
  scoreTotal: 0,
  linesCleared: 0,
  gamesPlayed: 0,
});

/**
 * Evaluates completion progress for a weekly challenge against current stats.
 *
 * @param challenge - Active weekly challenge.
 * @param stats - Accumulated weekly statistics.
 * @returns Normalized `WeeklyChallengeProgress`.
 */
export const getWeeklyChallengeProgress = (
  challenge: WeeklyChallenge,
  stats: WeeklyChallengeStats,
): WeeklyChallengeProgress => {
  const raw = stats[challenge.metric];
  const current = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  const safeGoal = challenge.goal > 0 ? challenge.goal : 1;
  const percent = Math.min(100, Math.round((current / safeGoal) * 100));
  return {
    current,
    percent,
    completed: current >= safeGoal,
  };
};

/**
 * Safely parses serialized weekly challenge statistics from storage, clamping
 * every field to a non-negative integer and falling back to zeroed stats on error.
 *
 * @param value - Serialized JSON string or `null`.
 * @returns Validated `WeeklyChallengeStats`.
 */
export const deserializeWeeklyStats = (value: string | null): WeeklyChallengeStats => {
  if (!value) return createEmptyWeeklyStats();

  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return createEmptyWeeklyStats();
    const record = parsed as Record<string, unknown>;

    const parseNonNegativeInt = (input: unknown): number => {
      const numeric = Number(input);
      return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
    };

    return {
      scoreTotal: parseNonNegativeInt(record.scoreTotal),
      linesCleared: parseNonNegativeInt(record.linesCleared),
      gamesPlayed: parseNonNegativeInt(record.gamesPlayed),
    };
  } catch {
    return createEmptyWeeklyStats();
  }
};
