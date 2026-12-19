import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THEME,
  getAvailableThemes,
  getInitialTheme,
  getThemeLabel,
  normalizeTheme,
} from './theme';

describe('theme helpers', () => {
  it('keeps pink as a first-class theme with localized labels', () => {
    expect(getThemeLabel('pink', 'tr')).toBe('Toz Pembe');
    expect(getThemeLabel('pink', 'en')).toBe('Dusty Pink');
  });

  it('keeps space as the canonical default and unlocks neon at 100 placed blocks', () => {
    expect(DEFAULT_THEME).toBe('space');
    expect(getAvailableThemes(0)).toContain('space');
    expect(getAvailableThemes(99)).not.toContain('neon');
    expect(getAvailableThemes(100)).toContain('neon');
  });

  it('falls back to space for unknown saved themes', () => {
    expect(normalizeTheme('unknown')).toBe('space');
    expect(normalizeTheme('pink')).toBe('pink');
  });

  it('starts fresh on space and restores any saved valid theme', () => {
    expect(getInitialTheme(null)).toBe('space');
    expect(getInitialTheme('unknown')).toBe('space');
    expect(getInitialTheme('pink')).toBe('pink');
    expect(getInitialTheme('wood')).toBe('wood');
    expect(getInitialTheme('space')).toBe('space');
  });
});
