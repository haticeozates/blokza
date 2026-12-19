/** Tracked metric identifier for daily quests. */
export type DailyQuestMetric = 'bestScore' | 'linesCleared' | 'blocksPlaced';

/** Bilingual text pair used by quest descriptors. */
export type LocalizedString = { tr: string; en: string };

/** Deterministic daily quest definition for a specific calendar day. */
export type DailyQuest = {
  /** Stable identifier combining metric and local date (`YYYY-MM-DD`). */
  id: string;
  /** Localized quest title. */
  title: LocalizedString;
  /** Localized quest description. */
  description: LocalizedString;
  /** Metric evaluated against `goal`. */
  metric: DailyQuestMetric;
  /** Target value needed to complete the quest. */
  goal: number;
  /** Short reward display string (e.g., `'+250 XP'`). */
  reward: string;
};

/** Mutable per-day statistics persisted in local storage. */
export type DailyQuestStats = {
  /** Best single-run score achieved today. */
  bestScore: number;
  /** Total rows/columns cleared today. */
  linesCleared: number;
  /** Total pieces placed today. */
  blocksPlaced: number;
};

/** Computed daily quest completion progress. */
export type DailyQuestProgress = {
  /** Current normalized metric value. */
  current: number;
  /** Completion percentage clamped to `[0, 100]`. */
  percent: number;
  /** Whether `current >= quest.goal`. */
  completed: boolean;
};

const QUEST_POOL: Array<Omit<DailyQuest, 'id'>> = [
  {
    title: { tr: 'Skor Avcısı', en: 'Score Hunter' },
    description: {
      tr: 'Bugün tek oyunda 750 skora ulaş.',
      en: 'Reach 750 score in a single game today.',
    },
    metric: 'bestScore',
    goal: 750,
    reward: '+250 XP',
  },
  {
    title: { tr: 'Temiz Tahta', en: 'Clean Board' },
    description: {
      tr: 'Bugün toplam 6 satır veya sütun patlat.',
      en: 'Clear a total of 6 lines today.',
    },
    metric: 'linesCleared',
    goal: 6,
    reward: '+250 XP',
  },
  {
    title: { tr: 'Blok Ustası', en: 'Block Master' },
    description: { tr: 'Bugün 35 blok yerleştir.', en: 'Place 35 blocks today.' },
    metric: 'blocksPlaced',
    goal: 35,
    reward: '+250 XP',
  },
];

/**
 * Formats a `Date` as a local calendar date key (`YYYY-MM-DD`). Falls back to
 * the current date if an invalid `Date` instance is passed.
 *
 * @param date - Date to format (defaults to `new Date()`).
 * @returns Local date string in `YYYY-MM-DD` format.
 */
export const getLocalDateKey = (date = new Date()): string => {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = safeDate.getFullYear();
  const month = `${safeDate.getMonth() + 1}`.padStart(2, '0');
  const day = `${safeDate.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const hashDateKey = (dateKey: string): number =>
  dateKey.split('').reduce((total, char) => total + char.charCodeAt(0), 0);

/**
 * Deterministically selects the daily quest for a given local date key.
 *
 * @param dateKey - Local calendar date string (`YYYY-MM-DD`).
 * @returns Active `DailyQuest` with a date-scoped `id`.
 */
export const getDailyQuest = (dateKey = getLocalDateKey()): DailyQuest => {
  const quest = QUEST_POOL[hashDateKey(dateKey) % QUEST_POOL.length];
  return {
    ...quest,
    id: `daily-${quest.metric.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`)}-${dateKey}`,
  };
};

/**
 * Evaluates completion progress for a daily quest against current daily stats.
 *
 * @param quest - Active daily quest.
 * @param stats - Accumulated stats for the current day.
 * @returns Normalized `DailyQuestProgress`.
 */
export const getDailyQuestProgress = (
  quest: DailyQuest,
  stats: DailyQuestStats,
): DailyQuestProgress => {
  const raw = stats[quest.metric];
  const current = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  const safeGoal = quest.goal > 0 ? quest.goal : 1;
  const percent = Math.min(100, Math.round((current / safeGoal) * 100));
  return {
    current,
    percent,
    completed: current >= safeGoal,
  };
};

/**
 * Creates a zeroed `DailyQuestStats` object for a fresh day.
 *
 * @returns Empty `DailyQuestStats`.
 */
export const createEmptyDailyStats = (): DailyQuestStats => ({
  bestScore: 0,
  linesCleared: 0,
  blocksPlaced: 0,
});

/**
 * Safely parses serialized daily quest statistics from storage, clamping each
 * counter to a non-negative integer.
 *
 * @param value - Serialized JSON string or `null`.
 * @returns Validated `DailyQuestStats`.
 */
export const deserializeDailyStats = (value: string | null): DailyQuestStats => {
  if (!value) return createEmptyDailyStats();
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return createEmptyDailyStats();
    const record = parsed as Record<string, unknown>;
    const toNonNegativeInt = (input: unknown): number => {
      const numeric = Number(input);
      return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
    };
    return {
      bestScore: toNonNegativeInt(record.bestScore),
      linesCleared: toNonNegativeInt(record.linesCleared),
      blocksPlaced: toNonNegativeInt(record.blocksPlaced),
    };
  } catch {
    return createEmptyDailyStats();
  }
};
