import { t, type Language } from './i18n';

export type Theme = 'ice' | 'wood' | 'pastel' | 'neon' | 'pink' | 'space';

export const BASE_THEMES: Theme[] = ['wood', 'pastel', 'neon', 'ice', 'pink'];

export const isTheme = (value: unknown): value is Theme => (
  value === 'ice' ||
  value === 'wood' ||
  value === 'pastel' ||
  value === 'neon' ||
  value === 'pink' ||
  value === 'space'
);

export const normalizeTheme = (value: unknown): Theme => (
  isTheme(value) ? value : 'wood'
);

export const getInitialTheme = (savedTheme?: unknown): Theme => normalizeTheme(savedTheme);

export const getAvailableThemes = (blocksPlaced: number): Theme[] => (
  blocksPlaced >= 100 ? [...BASE_THEMES, 'space'] : [...BASE_THEMES]
);

export const getThemeLabel = (theme: Theme, lang: Language): string => {
  const labels: Record<Theme, string> = {
    ice: t[lang].themeIce,
    wood: t[lang].themeWood,
    pastel: t[lang].themePastel,
    neon: t[lang].themeNeon,
    pink: t[lang].themePink,
    space: t[lang].themeSpace,
  };

  return labels[theme];
};
