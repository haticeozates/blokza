import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_HINT_KEY, safeStorage } from './storage';

describe('safeStorage helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('reads, writes, and removes string items safely', () => {
    expect(safeStorage.setItem(AUTH_HINT_KEY, '1')).toBe(true);
    expect(safeStorage.getItem(AUTH_HINT_KEY)).toBe('1');
    expect(safeStorage.removeItem(AUTH_HINT_KEY)).toBe(true);
    expect(safeStorage.getItem(AUTH_HINT_KEY)).toBeNull();
  });

  it('parses base-10 integers with NaN fallback and min/max clamping', () => {
    safeStorage.setItem('num_valid', '42');
    safeStorage.setItem('num_nan', 'not-a-number');
    safeStorage.setItem('num_neg', '-15');
    safeStorage.setItem('num_huge', '999999');

    expect(safeStorage.getInt('num_valid', 0, 0, 100)).toBe(42);
    expect(safeStorage.getInt('num_nan', 7, 0, 100)).toBe(7);
    expect(safeStorage.getInt('num_neg', 5, 0, 100)).toBe(0);
    expect(safeStorage.getInt('num_huge', 5, 0, 100)).toBe(100);
    expect(safeStorage.getInt('num_missing', 12)).toBe(12);
  });

  it('parses JSON safely and falls back on malformed payloads', () => {
    safeStorage.setItem('json_ok', JSON.stringify({ score: 500 }));
    safeStorage.setItem('json_bad', '{broken');

    expect(safeStorage.getJson('json_ok', { score: 0 })).toEqual({ score: 500 });
    expect(safeStorage.getJson('json_bad', { score: 0 })).toEqual({ score: 0 });
  });

  it('never throws when localStorage access throws SecurityError', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(safeStorage.getItem('any')).toBeNull();
    expect(safeStorage.setItem('any', 'value')).toBe(false);
    expect(safeStorage.removeItem('any')).toBe(false);
    expect(safeStorage.getInt('any', 9)).toBe(9);
  });
});
