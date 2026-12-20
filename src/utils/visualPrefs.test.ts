import { describe, expect, it } from 'vitest';
import {
  BLOCK_STYLE_STORAGE_KEY,
  SYMBOL_MODE_STORAGE_KEY,
  getColorSymbolIndex,
  readBlockStyle,
  readSymbolMode,
  saveBlockStyle,
  saveSymbolMode,
} from './visualPrefs';

const createMemoryStorage = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
};

const createThrowingStorage = () => ({
  getItem: () => {
    throw new Error('storage blocked');
  },
  setItem: () => {
    throw new Error('storage quota exceeded');
  },
});

describe('visualPrefs helpers', () => {
  it('defaults block style to classic and persists classic/crystal choices', () => {
    const storage = createMemoryStorage();
    expect(readBlockStyle(storage)).toBe('classic');

    expect(saveBlockStyle('crystal', storage)).toBe(true);
    expect(storage.getItem(BLOCK_STYLE_STORAGE_KEY)).toBe('crystal');
    expect(readBlockStyle(storage)).toBe('crystal');

    expect(saveBlockStyle('classic', storage)).toBe(true);
    expect(readBlockStyle(storage)).toBe('classic');

    storage.setItem(BLOCK_STYLE_STORAGE_KEY, 'unknown-style');
    expect(readBlockStyle(storage)).toBe('classic');
  });

  it('defaults symbol mode to false and persists boolean toggles', () => {
    const storage = createMemoryStorage();
    expect(readSymbolMode(storage)).toBe(false);

    expect(saveSymbolMode(true, storage)).toBe(true);
    expect(storage.getItem(SYMBOL_MODE_STORAGE_KEY)).toBe('true');
    expect(readSymbolMode(storage)).toBe(true);

    expect(saveSymbolMode(false, storage)).toBe(true);
    expect(readSymbolMode(storage)).toBe(false);
  });

  it('maps var(--color-1..6) tokens to deterministic symbol indices 0..5', () => {
    expect(getColorSymbolIndex('var(--color-1)')).toBe(0);
    expect(getColorSymbolIndex('var(--color-2)')).toBe(1);
    expect(getColorSymbolIndex('var(--color-3)')).toBe(2);
    expect(getColorSymbolIndex('var(--color-4)')).toBe(3);
    expect(getColorSymbolIndex('var(--color-5)')).toBe(4);
    expect(getColorSymbolIndex('var(--color-6)')).toBe(5);
    expect(getColorSymbolIndex('  var(--color-3)  ')).toBe(2);

    expect(getColorSymbolIndex('var(--color-7)')).toBeNull();
    expect(getColorSymbolIndex('#ffffff')).toBeNull();
    expect(getColorSymbolIndex(null)).toBeNull();
    expect(getColorSymbolIndex(undefined)).toBeNull();
  });

  it('recovers gracefully when storage throws', () => {
    const throwingStorage = createThrowingStorage();
    expect(readBlockStyle(throwingStorage)).toBe('classic');
    expect(saveBlockStyle('crystal', throwingStorage)).toBe(false);
    expect(readSymbolMode(throwingStorage)).toBe(false);
    expect(saveSymbolMode(true, throwingStorage)).toBe(false);
  });
});
