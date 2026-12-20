import { describe, expect, it, beforeEach } from 'vitest';
import { sounds } from './sounds';

describe('sounds manager', () => {
  beforeEach(() => {
    localStorage.clear();
    sounds.enabled = true;
    sounds.musicEnabled = true;
    sounds.volume = 0.8;
  });

  it('clamps and persists master volume cleanly', () => {
    sounds.volume = 1.5;
    expect(sounds.volume).toBe(1);
    expect(localStorage.getItem('bb_sound_volume')).toBe('1.00');

    sounds.volume = -0.3;
    expect(sounds.volume).toBe(0);
    expect(localStorage.getItem('bb_sound_volume')).toBe('0.00');
  });

  it('persists musicEnabled preference', () => {
    sounds.musicEnabled = false;
    expect(sounds.musicEnabled).toBe(false);
    expect(localStorage.getItem('bb_music_enabled')).toBe('false');

    sounds.musicEnabled = true;
    expect(sounds.musicEnabled).toBe(true);
    expect(localStorage.getItem('bb_music_enabled')).toBe('true');
  });

  it('handles unlock and all SFX safely when AudioContext is unavailable in jsdom', () => {
    expect(() => sounds.unlock()).not.toThrow();
    expect(() => sounds.playPickup()).not.toThrow();
    expect(() => sounds.playPop()).not.toThrow();
    expect(() => sounds.playCrush()).not.toThrow();
    expect(() => sounds.playCombo(3)).not.toThrow();
    expect(() => sounds.playGameOver()).not.toThrow();
    expect(() => sounds.playAllClear()).not.toThrow();
  });
});
