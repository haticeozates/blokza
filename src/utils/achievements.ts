import type { TranslationKey } from './i18n';
import { safeStorage } from './storage';

/** Storage key storing the array of already-unlocked achievement IDs. */
export const ACHIEVEMENTS_STORAGE_KEY = 'bb_achievements_v1';

/** Minimal storage interface accepted by achievement persistence helpers. */
export type AchievementsStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Stable identifiers for every Blokza lifetime achievement badge. */
export type AchievementId =
  | 'first_game'
  | 'line_hunter'
  | 'combo_master'
  | 'all_clear'
  | 'score_5k'
  | 'streak_3'
  | 'daily_player'
  | 'blocks_1k';

/** Aggregated progress metrics fed into `evaluateAchievements`. */
export interface AchievementInput {
  /** Total completed games played. */
  gamesPlayed: number;
  /** Total rows and columns cleared across all runs. */
  totalLinesCleared: number;
  /** Highest consecutive line-clear combo multiplier ever achieved. */
  bestCombo: number;
  /** Total complete empty-board All-Clears achieved. */
  allClears: number;
  /** All-time classic high score. */
  highScore: number;
  /** Longest daily play streak in consecutive days. */
  bestStreak: number;
  /** Best score achieved on the Daily Board. */
  dailyBestScore: number;
  /** Cumulative blocks placed across all runs. */
  blocksPlaced: number;
}

/** Computed status of a single achievement badge. */
export interface AchievementStatus {
  /** Stable achievement identifier. */
  id: AchievementId;
  /** Localization key for the achievement title. */
  titleKey: TranslationKey;
  /** Localization key for the achievement description. */
  descKey: TranslationKey;
  /** Clamped current progress value (`0..target`). */
  current: number;
  /** Milestone threshold required to unlock. */
  target: number;
  /** Integer progress percentage (`0..100`). */
  percent: number;
  /** Whether the milestone has been reached. */
  unlocked: boolean;
}

/** Result returned by `syncUnlockedAchievements`. */
export interface AchievementSyncResult {
  /** Full evaluated list of achievement statuses. */
  achievements: AchievementStatus[];
  /** Achievements that transitioned to unlocked since the previous persisted snapshot. */
  newlyUnlocked: AchievementStatus[];
}

interface AchievementDefinition {
  id: AchievementId;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  target: number;
  selectMetric: (input: AchievementInput) => number;
}

const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = [
  {
    id: 'first_game',
    titleKey: 'achFirstGameTitle',
    descKey: 'achFirstGameDesc',
    target: 1,
    selectMetric: (input) => input.gamesPlayed,
  },
  {
    id: 'line_hunter',
    titleKey: 'achLineHunterTitle',
    descKey: 'achLineHunterDesc',
    target: 25,
    selectMetric: (input) => input.totalLinesCleared,
  },
  {
    id: 'combo_master',
    titleKey: 'achComboMasterTitle',
    descKey: 'achComboMasterDesc',
    target: 4,
    selectMetric: (input) => input.bestCombo,
  },
  {
    id: 'all_clear',
    titleKey: 'achAllClearTitle',
    descKey: 'achAllClearDesc',
    target: 1,
    selectMetric: (input) => input.allClears,
  },
  {
    id: 'score_5k',
    titleKey: 'achScore5kTitle',
    descKey: 'achScore5kDesc',
    target: 5000,
    selectMetric: (input) => input.highScore,
  },
  {
    id: 'streak_3',
    titleKey: 'achStreak3Title',
    descKey: 'achStreak3Desc',
    target: 3,
    selectMetric: (input) => input.bestStreak,
  },
  {
    id: 'daily_player',
    titleKey: 'achDailyPlayerTitle',
    descKey: 'achDailyPlayerDesc',
    target: 1000,
    selectMetric: (input) => input.dailyBestScore,
  },
  {
    id: 'blocks_1k',
    titleKey: 'achBlocks1kTitle',
    descKey: 'achBlocks1kDesc',
    target: 1000,
    selectMetric: (input) => input.blocksPlaced,
  },
] as const;

const VALID_IDS = new Set<string>(ACHIEVEMENT_DEFINITIONS.map((def) => def.id));

const toNonNegativeInt = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/**
 * Purely evaluates all 8 lifetime Blokza achievements against current player metrics.
 *
 * @param input - Current player progress metrics.
 * @returns Ordered array of `AchievementStatus` items.
 */
export const evaluateAchievements = (input: AchievementInput): AchievementStatus[] =>
  ACHIEVEMENT_DEFINITIONS.map((def) => {
    const rawValue = toNonNegativeInt(def.selectMetric(input));
    const current = Math.min(def.target, rawValue);
    const unlocked = rawValue >= def.target;
    const percent = unlocked ? 100 : Math.min(99, Math.round((current / def.target) * 100));

    return {
      id: def.id,
      titleKey: def.titleKey,
      descKey: def.descKey,
      current,
      target: def.target,
      percent,
      unlocked,
    };
  });

/**
 * Reads the persisted list of previously unlocked achievement IDs from storage.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Deduplicated array of valid `AchievementId` strings.
 */
export const readUnlockedAchievementIds = (
  storage: AchievementsStorage = safeStorage,
): AchievementId[] => {
  try {
    const raw = storage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<AchievementId>();
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_IDS.has(item)) {
        seen.add(item as AchievementId);
      }
    }
    return Array.from(seen);
  } catch {
    return [];
  }
};

/**
 * Evaluates achievements and synchronizes the unlocked ID snapshot in storage.
 *
 * When storage has never been seeded (`null`), silently stores all currently
 * unlocked IDs and returns `newlyUnlocked: []` so returning players are not
 * spammed with retroactive unlock toasts on first load.
 *
 * @param input - Current player progress metrics.
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Evaluated achievements alongside any genuinely newly unlocked badges.
 */
export const syncUnlockedAchievements = (
  input: AchievementInput,
  storage: AchievementsStorage = safeStorage,
): AchievementSyncResult => {
  const achievements = evaluateAchievements(input);
  const currentUnlockedIds = achievements.filter((item) => item.unlocked).map((item) => item.id);

  let rawStored: string | null = null;
  try {
    rawStored = storage.getItem(ACHIEVEMENTS_STORAGE_KEY);
  } catch {
    return { achievements, newlyUnlocked: [] };
  }

  if (rawStored === null) {
    try {
      storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(currentUnlockedIds));
    } catch {
      // Ignore storage quota/security errors.
    }
    return { achievements, newlyUnlocked: [] };
  }

  const knownSet = new Set<AchievementId>(readUnlockedAchievementIds(storage));
  const newlyUnlocked = achievements.filter((item) => item.unlocked && !knownSet.has(item.id));

  if (newlyUnlocked.length > 0) {
    const merged = Array.from(new Set<AchievementId>([...knownSet, ...currentUnlockedIds]));
    try {
      storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota/security errors.
    }
  }

  return { achievements, newlyUnlocked };
};
