import { MAX_PLAYER_NAME_LENGTH } from './scoreSafety';
import { safeStorage } from './storage';

/** Storage key for the player's local display name. */
export const PLAYER_NAME_STORAGE_KEY = 'blockBlastPlayerName';

const PLACEHOLDER_NAMES = new Set(['', 'Oyuncu', 'Anonim', 'Player', 'Anonymous']);
const GUEST_ALPHABET_SIZE = 36 ** 6;

/** Minimal storage interface accepted by player identity helpers. */
export type NameStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Generates a compact uppercase guest display name (`User-XXXXXX`).
 *
 * @param random - Optional PRNG returning `[0, 1)` (defaults to `Math.random`).
 * @returns Generated guest display name within `MAX_PLAYER_NAME_LENGTH`.
 */
export const createGuestPlayerName = (random: () => number = Math.random): string => {
  const raw = random();
  const clamped = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
  const value = Math.floor(clamped * GUEST_ALPHABET_SIZE)
    .toString(36)
    .padStart(6, '0')
    .slice(-6)
    .toUpperCase();

  return `User-${value}`.slice(0, MAX_PLAYER_NAME_LENGTH);
};

const cleanName = (name: string | null | undefined): string =>
  (name ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NAME_LENGTH);

/**
 * Reads an existing valid player name from storage, or generates and persists a
 * fresh guest name when absent or equal to a legacy placeholder.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @param random - Optional PRNG for deterministic testing.
 * @returns Active non-empty display name.
 */
export const getOrCreatePlayerName = (
  storage: NameStorage = safeStorage,
  random: () => number = Math.random,
): string => {
  let storedRaw: string | null = null;
  try {
    storedRaw = storage.getItem(PLAYER_NAME_STORAGE_KEY);
  } catch {
    storedRaw = null;
  }

  const savedName = cleanName(storedRaw);
  if (savedName && !PLACEHOLDER_NAMES.has(savedName)) return savedName;

  const guestName = createGuestPlayerName(random);
  try {
    storage.setItem(PLAYER_NAME_STORAGE_KEY, guestName);
  } catch {
    // Ignore storage quota/security errors and return the generated in-memory name.
  }
  return guestName;
};

/**
 * Resolves the final player display name when saving an edit dialog: uses the
 * cleaned draft when non-empty, otherwise retains the valid current name, or
 * generates a new guest name as a final fallback.
 *
 * @param draftName - User-entered draft value.
 * @param currentName - Existing player display name.
 * @param random - Optional PRNG for fallback generation.
 * @returns Validated non-empty player display name.
 */
export const resolveEditablePlayerName = (
  draftName: string,
  currentName: string,
  random: () => number = Math.random,
): string => {
  const cleanedDraft = cleanName(draftName);
  if (cleanedDraft) return cleanedDraft;

  const cleanedCurrentName = cleanName(currentName);
  if (cleanedCurrentName && !PLACEHOLDER_NAMES.has(cleanedCurrentName)) {
    return cleanedCurrentName;
  }

  return createGuestPlayerName(random);
};
