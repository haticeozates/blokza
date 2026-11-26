import { describe, expect, it, vi } from 'vitest';
import {
  createGuestPlayerName,
  getOrCreatePlayerName,
  resolveEditablePlayerName,
} from './playerIdentity';

const createMemoryStorage = (initial: Record<string, string> = {}) => {
  const values = new Map(Object.entries(initial));

  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
};

describe('player identity', () => {
  it('creates a short guest name with the User prefix', () => {
    expect(createGuestPlayerName(() => 0.42)).toMatch(/^User-[A-Z0-9]{6}$/);
  });

  it('persists a generated name when no player name exists', () => {
    const storage = createMemoryStorage();

    const name = getOrCreatePlayerName(storage, () => 0.12);

    expect(name).toMatch(/^User-[A-Z0-9]{6}$/);
    expect(storage.setItem).toHaveBeenCalledWith('blockBlastPlayerName', name);
  });

  it('replaces old placeholder names with a generated name', () => {
    const storage = createMemoryStorage({ blockBlastPlayerName: 'Oyuncu' });

    const name = getOrCreatePlayerName(storage, () => 0.8);

    expect(name).toMatch(/^User-[A-Z0-9]{6}$/);
    expect(name).not.toBe('Oyuncu');
  });

  it('keeps a saved custom name unchanged', () => {
    const storage = createMemoryStorage({ blockBlastPlayerName: 'Hatice' });

    expect(getOrCreatePlayerName(storage)).toBe('Hatice');
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('uses the current name when an edit is saved blank', () => {
    expect(resolveEditablePlayerName('', 'User-ABC123')).toBe('User-ABC123');
  });
});
