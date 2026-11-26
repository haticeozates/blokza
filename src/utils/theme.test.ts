import { describe, expect, it } from 'vitest';
import { getAvailableThemes, getInitialTheme, getThemeLabel, normalizeTheme } from './theme';

describe('theme helpers', () => {
  it('keeps pink as a first-class theme with localized labels', () => {
    expect(getThemeLabel('pink', 'tr')).toBe('Toz Pembe');
    expect(getThemeLabel('pink', 'en')).toBe('Dusty Pink');
  });

  it('unlocks space only after the block milestone', () => {
    expect(getAvailableThemes(99)).not.toContain('space');
    expect(getAvailableThemes(100)).toContain('space');
  });

  it('falls back to wood for unknown saved themes', () => {
    expect(normalizeTheme('unknown')).toBe('wood');
    expect(normalizeTheme('pink')).toBe('pink');
  });

  it('starts fresh on wood but restores a saved valid theme', () => {
    expect(getInitialTheme(null)).toBe('wood');
    expect(getInitialTheme('unknown')).toBe('wood');
    expect(getInitialTheme('pink')).toBe('pink');
    expect(getInitialTheme('space')).toBe('space');
  });
});
