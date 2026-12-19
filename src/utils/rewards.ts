import { t, type Language } from './i18n';

/** Identifier for unlockable cumulative player badges. */
export type PlayerBadge = 'silver-star' | 'gold-crown';

/** Translation key corresponding to a player badge title. */
export type BadgeLabelKey = 'badgeSilverTitle' | 'badgeGoldTitle';

/**
 * Progress descriptor for the player's next unreached badge milestone, or `null`
 * once all milestones have been unlocked.
 */
export type NextReward = {
  /** Badge identifier for this milestone. */
  badge: PlayerBadge;
  /** Translation key for the badge title. */
  labelKey: BadgeLabelKey;
  /** Cumulative placed blocks required to unlock this badge. */
  target: number;
  /** Current normalized placed-block count. */
  current: number;
  /** Remaining blocks needed to reach `target`. */
  remaining: number;
  /** Completion percentage clamped to `[0, 100]`. */
  percent: number;
  /** Localized badge labels sourced from `i18n.ts`. */
  label: {
    tr: string;
    en: string;
  };
} | null;

const BADGE_LABEL_KEYS: Record<PlayerBadge, BadgeLabelKey> = {
  'silver-star': 'badgeSilverTitle',
  'gold-crown': 'badgeGoldTitle',
};

/**
 * Returns the highest badge unlocked for a player's cumulative placed blocks.
 *
 * @param blocksPlaced - Cumulative blocks placed.
 * @returns Unlocked `PlayerBadge` or `null` if below 500 blocks.
 */
export const getPlayerBadge = (blocksPlaced: number): PlayerBadge | null => {
  const safeBlocks = Number.isFinite(blocksPlaced) ? blocksPlaced : 0;
  if (safeBlocks >= 2000) return 'gold-crown';
  if (safeBlocks >= 500) return 'silver-star';
  return null;
};

/**
 * Returns the `i18n` translation key for a given player badge.
 *
 * @param badge - Player badge identifier.
 * @returns Translation key in `t[lang]`.
 */
export const getPlayerBadgeLabelKey = (badge: PlayerBadge): BadgeLabelKey =>
  BADGE_LABEL_KEYS[badge];

/**
 * Returns the localized display label for a player badge using `i18n.ts`.
 *
 * @param badge - Player badge identifier.
 * @param lang - Active UI language.
 * @returns Localized badge label.
 */
export const getPlayerBadgeLabel = (badge: PlayerBadge, lang: Language): string =>
  t[lang][BADGE_LABEL_KEYS[badge]];

/**
 * Computes progress toward the next unlockable player badge milestone.
 *
 * @param blocksPlaced - Cumulative blocks placed by the player.
 * @returns Next badge milestone descriptor, or `null` when all badges are unlocked.
 */
export const getNextReward = (blocksPlaced: number): NextReward => {
  const safeBlocks = Number.isFinite(blocksPlaced) ? blocksPlaced : 0;
  const current = Math.max(0, Math.floor(safeBlocks));
  const target = current < 500 ? 500 : current < 2000 ? 2000 : null;
  if (target === null) return null;

  const badge: PlayerBadge = target === 500 ? 'silver-star' : 'gold-crown';
  const labelKey = BADGE_LABEL_KEYS[badge];

  return {
    badge,
    labelKey,
    target,
    current,
    remaining: target - current,
    percent: Math.min(100, Math.round((current / target) * 100)),
    label: {
      tr: t.tr[labelKey],
      en: t.en[labelKey],
    },
  };
};

/** Computed player level, rank title, and XP bar progress. */
export interface PlayerLevelInfo {
  /** Current player level (`>= 1`). */
  level: number;
  /** Localized rank title. */
  title: string;
  /** Completion percentage within the current level (`0..100`). */
  progress: number;
  /** XP accumulated within the current level. */
  currentLevelXp: number;
  /** XP required to advance to the next level. */
  xpNeeded: number;
}

/**
 * Computes player level, localized rank title, and progress bar percentages
 * from cumulative XP.
 *
 * @param currentXp - Cumulative XP integer.
 * @param lang - Active UI locale.
 * @returns Computed `PlayerLevelInfo`.
 */
export const computeLevelInfo = (currentXp: number, lang: Language): PlayerLevelInfo => {
  const safeXp = Number.isFinite(currentXp) ? Math.max(0, Math.floor(currentXp)) : 0;
  let level = 1;
  let xpNeeded = 100;
  let accumulated = 0;

  while (safeXp >= accumulated + xpNeeded) {
    accumulated += xpNeeded;
    level++;
    xpNeeded = Math.floor(xpNeeded * 1.5);
  }

  const currentLevelXp = safeXp - accumulated;
  const progress = (currentLevelXp / xpNeeded) * 100;
  const copy = t[lang];
  let title = copy.rankRookie;
  if (level >= 5) title = copy.rankBreaker;
  if (level >= 10) title = copy.rankMaster;
  if (level >= 20) title = copy.rankLegend;
  if (level >= 50) title = copy.rankGod;

  return { level, title, progress, currentLevelXp, xpNeeded };
};
