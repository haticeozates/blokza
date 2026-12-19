import { t, type Language } from './i18n';

/**
 * Supported visual theme identifiers matching `[data-theme]` CSS token sets.
 */
export type Theme = 'space' | 'wood' | 'pastel' | 'neon' | 'ice' | 'pink';

/**
 * Canonical default theme matching `index.html` (`#13162a`) and `:root` tokens.
 */
export const DEFAULT_THEME: Theme = 'space';

/**
 * Themes available immediately to all players from their first session.
 */
export const BASE_THEMES: Theme[] = ['space', 'wood', 'pastel', 'ice', 'pink'];

/**
 * Milestone theme unlocked once the player reaches `THEME_UNLOCK_BLOCKS`.
 */
export const UNLOCKABLE_THEME: Theme = 'neon';

/**
 * Cumulative blocks-placed milestone required to unlock `UNLOCKABLE_THEME`.
 */
export const THEME_UNLOCK_BLOCKS = 100;

/**
 * Type guard verifying whether an unknown value is a valid `Theme` identifier.
 *
 * @param value - Candidate value (e.g., from storage).
 * @returns `true` if `value` matches one of the 6 supported themes.
 */
export const isTheme = (value: unknown): value is Theme =>
  value === 'space' ||
  value === 'wood' ||
  value === 'pastel' ||
  value === 'neon' ||
  value === 'ice' ||
  value === 'pink';

/**
 * Normalizes any unknown value into a valid `Theme`, falling back to `'space'`.
 *
 * @param value - Candidate theme value.
 * @returns Validated `Theme` or `DEFAULT_THEME`.
 */
export const normalizeTheme = (value: unknown): Theme => (isTheme(value) ? value : DEFAULT_THEME);

/**
 * Resolves the initial theme from persisted storage, defaulting to `'space'`.
 *
 * @param savedTheme - Previously saved theme value, if any.
 * @returns Initial valid `Theme`.
 */
export const getInitialTheme = (savedTheme?: unknown): Theme => normalizeTheme(savedTheme);

/**
 * Returns the list of themes currently unlocked for a given placed-block count.
 *
 * @param blocksPlaced - Cumulative blocks placed by the player.
 * @returns Ordered array of selectable `Theme` identifiers.
 */
export const getAvailableThemes = (blocksPlaced: number): Theme[] => {
  const safeBlocks = Number.isFinite(blocksPlaced) ? blocksPlaced : 0;
  return safeBlocks >= THEME_UNLOCK_BLOCKS ? [...BASE_THEMES, UNLOCKABLE_THEME] : [...BASE_THEMES];
};

/**
 * Returns the localized display label for a given theme.
 *
 * @param theme - Theme identifier.
 * @param lang - Active UI language.
 * @returns Localized human-readable theme name.
 */
export const getThemeLabel = (theme: Theme, lang: Language): string => {
  const labels: Record<Theme, string> = {
    space: t[lang].themeSpace,
    wood: t[lang].themeWood,
    pastel: t[lang].themePastel,
    neon: t[lang].themeNeon,
    ice: t[lang].themeIce,
    pink: t[lang].themePink,
  };

  return labels[theme];
};
