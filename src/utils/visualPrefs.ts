import { safeStorage } from './storage';

/** Supported visual block surface style options. */
export type BlockStyle = 'classic' | 'crystal';

/** Storage key for the player's selected block style (`'classic' | 'crystal'`). */
export const BLOCK_STYLE_STORAGE_KEY = 'bb_block_style_v1';

/** Storage key for the colorblind-accessible symbol overlay toggle. */
export const SYMBOL_MODE_STORAGE_KEY = 'bb_symbol_mode_v1';

/** Minimal storage interface accepted by visual preference helpers. */
export type VisualPrefsStorage = Pick<Storage, 'getItem' | 'setItem'>;

const COLOR_TOKEN_TO_SYMBOL_INDEX: Record<string, number> = {
  'var(--color-1)': 0,
  'var(--color-2)': 1,
  'var(--color-3)': 2,
  'var(--color-4)': 3,
  'var(--color-5)': 4,
  'var(--color-6)': 5,
};

/**
 * Reads the persisted block visual style from storage, defaulting to `'classic'`.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Active `BlockStyle`.
 */
export const readBlockStyle = (storage: VisualPrefsStorage = safeStorage): BlockStyle => {
  try {
    return storage.getItem(BLOCK_STYLE_STORAGE_KEY) === 'crystal' ? 'crystal' : 'classic';
  } catch {
    return 'classic';
  }
};

/**
 * Persists the player's chosen block visual style safely without throwing.
 *
 * @param style - Block surface style (`'classic'` or `'crystal'`).
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns `true` if persisted successfully, `false` on error.
 */
export const saveBlockStyle = (
  style: BlockStyle,
  storage: VisualPrefsStorage = safeStorage,
): boolean => {
  const safeStyle: BlockStyle = style === 'crystal' ? 'crystal' : 'classic';
  try {
    storage.setItem(BLOCK_STYLE_STORAGE_KEY, safeStyle);
    return true;
  } catch {
    return false;
  }
};

/**
 * Reads whether colorblind-friendly block symbol mode is enabled (defaults to `false`).
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns `true` when symbol overlays are enabled.
 */
export const readSymbolMode = (storage: VisualPrefsStorage = safeStorage): boolean => {
  try {
    return storage.getItem(SYMBOL_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

/**
 * Persists the colorblind symbol overlay preference safely without throwing.
 *
 * @param enabled - Whether symbol overlays should be rendered on blocks.
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns `true` if persisted successfully, `false` on error.
 */
export const saveSymbolMode = (
  enabled: boolean,
  storage: VisualPrefsStorage = safeStorage,
): boolean => {
  try {
    storage.setItem(SYMBOL_MODE_STORAGE_KEY, String(Boolean(enabled)));
    return true;
  } catch {
    return false;
  }
};

/**
 * Maps a Blokza theme color CSS variable (`var(--color-1)`..`var(--color-6)`)
 * to its deterministic symbol index (`0..5`) for colorblind-accessible overlays.
 *
 * @param color - CSS color token string.
 * @returns Symbol index `0..5`, or `null` if the string is unrecognized.
 */
export const getColorSymbolIndex = (color: string | null | undefined): number | null => {
  if (typeof color !== 'string') return null;
  const trimmed = color.trim();
  const index = COLOR_TOKEN_TO_SYMBOL_INDEX[trimmed];
  return typeof index === 'number' ? index : null;
};
