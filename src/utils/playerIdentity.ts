import { MAX_PLAYER_NAME_LENGTH } from './scoreSafety';

export const PLAYER_NAME_STORAGE_KEY = 'blockBlastPlayerName';

const PLACEHOLDER_NAMES = new Set(['', 'Oyuncu', 'Anonim']);
const GUEST_ALPHABET_SIZE = 36 ** 6;

type NameStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const createGuestPlayerName = (random: () => number = Math.random) => {
  const value = Math.floor(random() * GUEST_ALPHABET_SIZE)
    .toString(36)
    .padStart(6, '0')
    .slice(-6)
    .toUpperCase();

  return `User-${value}`.slice(0, MAX_PLAYER_NAME_LENGTH);
};

const cleanName = (name: string | null | undefined) => (name || '').trim().slice(0, MAX_PLAYER_NAME_LENGTH);

export const getOrCreatePlayerName = (
  storage: NameStorage,
  random: () => number = Math.random,
) => {
  const savedName = cleanName(storage.getItem(PLAYER_NAME_STORAGE_KEY));
  if (savedName && !PLACEHOLDER_NAMES.has(savedName)) return savedName;

  const guestName = createGuestPlayerName(random);
  storage.setItem(PLAYER_NAME_STORAGE_KEY, guestName);
  return guestName;
};

export const resolveEditablePlayerName = (
  draftName: string,
  currentName: string,
  random: () => number = Math.random,
) => {
  const cleanedDraft = cleanName(draftName);
  if (cleanedDraft) return cleanedDraft;

  const cleanedCurrentName = cleanName(currentName);
  if (cleanedCurrentName && !PLACEHOLDER_NAMES.has(cleanedCurrentName)) return cleanedCurrentName;

  return createGuestPlayerName(random);
};
