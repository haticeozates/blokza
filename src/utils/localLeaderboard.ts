import type { LeaderboardEntry } from '../types/leaderboard';
import { normalizeBlocksPlaced, normalizePlayerName, normalizeScore } from './scoreSafety';
import { safeStorage } from './storage';

/** Storage key for the device-local leaderboard array. */
export const LOCAL_LEADERBOARD_KEY = 'bb_local_leaderboard';

/** Stable entry identifier used for the current device player when no explicit ID is given. */
export const LOCAL_PLAYER_ENTRY_ID = 'local-player';

/** Minimal storage interface accepted by local leaderboard helpers. */
export type LeaderboardStorage = Pick<Storage, 'getItem' | 'setItem'>;

const RIVAL_NAMES = ['Deniz', 'Ece', 'Mira', 'Atlas', 'Lina', 'Aras'] as const;
const RIVAL_SCORE_STEPS = [0.94, 0.78, 0.63, 0.5, 0.39, 0.28] as const;

const sanitizeEntry = (entry: Partial<LeaderboardEntry>): LeaderboardEntry | null => {
  const score = typeof entry.score === 'number' ? normalizeScore(entry.score) : null;
  if (score === null) return null;

  return {
    id: typeof entry.id === 'string' && entry.id.trim().length > 0 ? entry.id.trim() : undefined,
    name: normalizePlayerName(entry.name),
    score,
    blocksPlaced: normalizeBlocksPlaced(entry.blocksPlaced ?? 0),
    timestamp: entry.timestamp ?? null,
    source: entry.source === 'global' || entry.source === 'rival' ? entry.source : 'local',
  };
};

const getMergeKey = (entry: LeaderboardEntry, index: number): string => {
  if (entry.source === 'rival') {
    return `rival:${entry.id ?? index}`;
  }
  if (entry.id) {
    return `id:${entry.id}`;
  }
  return `legacy:${entry.source ?? 'global'}:${entry.name.toLowerCase()}`;
};

/**
 * Generates a compact set of 6 target rival leaderboard entries scaled to a
 * reference high score so new or offline players always have nearby goals.
 *
 * @param baseScore - Highest score currently on the board.
 * @returns Array of 6 generated rival `LeaderboardEntry` records.
 */
export const getRivalLeaderboardEntries = (baseScore = 0): LeaderboardEntry[] => {
  const safeBase = Number.isFinite(baseScore) ? baseScore : 0;
  const target = Math.max(1800, Math.floor(safeBase));

  return RIVAL_NAMES.map((name, index) => {
    const score = Math.max(
      420,
      Math.round((target * RIVAL_SCORE_STEPS[index] + (index + 1) * 135) / 5) * 5,
    );

    return {
      id: `rival-${index + 1}`,
      name,
      score,
      blocksPlaced: Math.max(80, Math.floor(score / 9) + index * 23),
      timestamp: 0,
      source: 'rival',
    };
  });
};

/**
 * Safely reads, validates, and returns the top 10 device-local leaderboard entries.
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @returns Sorted array of up to 10 valid local `LeaderboardEntry` rows.
 */
export const readLocalLeaderboard = (
  storage: LeaderboardStorage = safeStorage,
): LeaderboardEntry[] => {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(LOCAL_LEADERBOARD_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((item) =>
        item && typeof item === 'object' ? sanitizeEntry(item as Partial<LeaderboardEntry>) : null,
      )
      .filter((item): item is LeaderboardEntry => item !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [];
  }
};

/**
 * Records or updates a local leaderboard entry keyed by stable `entryId`
 * (preventing duplicate rows when a player renames themselves and avoiding
 * collisions with synthetic rivals).
 *
 * @param storage - Storage backend (defaults to `safeStorage`).
 * @param name - Current display name of the player.
 * @param score - Achieved game score.
 * @param blocksPlaced - Cumulative blocks placed (for badge rendering).
 * @param entryId - Optional stable identifier (defaults to `LOCAL_PLAYER_ENTRY_ID`).
 * @returns Updated top-10 local leaderboard array.
 */
export const saveLocalLeaderboardEntry = (
  storage: LeaderboardStorage = safeStorage,
  name: string,
  score: number,
  blocksPlaced = 0,
  entryId: string = LOCAL_PLAYER_ENTRY_ID,
): LeaderboardEntry[] => {
  const normalizedScore = normalizeScore(score);
  if (normalizedScore === null) return readLocalLeaderboard(storage);

  const normalizedName = normalizePlayerName(name);
  const normalizedBlocksPlaced = normalizeBlocksPlaced(blocksPlaced);
  const stableId = entryId.trim() || LOCAL_PLAYER_ENTRY_ID;
  const current = readLocalLeaderboard(storage);
  const existing = current.find(
    (entry) => entry.id === stableId || (!entry.id && entry.name === normalizedName) || entry.id === normalizedName,
  );
  const withoutExisting = current.filter((entry) => entry !== existing);

  const nextEntry: LeaderboardEntry = {
    id: stableId,
    name: normalizedName,
    score: Math.max(existing?.score ?? 0, normalizedScore),
    blocksPlaced: Math.max(existing?.blocksPlaced ?? 0, normalizedBlocksPlaced),
    timestamp: Date.now(),
    source: 'local',
  };

  const entries = [nextEntry, ...withoutExisting]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  try {
    storage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota/security errors; caller still receives updated in-memory entries.
  }
  return entries;
};

/**
 * Merges global archive entries, device-local entries, and scaled target rivals
 * into a sorted top-10 list. Deduplicates strictly by stable `id` (isolated per
 * source for rivals) so real players sharing a name with a rival never collide.
 *
 * @param globalEntries - Verified entries fetched from Firestore.
 * @param localEntries - Device-local entries from storage.
 * @returns Merged top-10 leaderboard list sorted descending by score.
 */
export const mergeLeaderboardEntries = (
  globalEntries: LeaderboardEntry[],
  localEntries: LeaderboardEntry[],
): LeaderboardEntry[] => {
  const byKey = new Map<string, LeaderboardEntry>();
  const strongestScore = Math.max(
    0,
    ...globalEntries.map((entry) => entry.score),
    ...localEntries.map((entry) => entry.score),
  );
  const rivalEntries = getRivalLeaderboardEntries(strongestScore);

  [...globalEntries, ...localEntries, ...rivalEntries].forEach((entry, index) => {
    const key = getMergeKey(entry, index);
    const existing = byKey.get(key);
    if (
      !existing ||
      entry.score > existing.score ||
      (entry.blocksPlaced ?? 0) > (existing.blocksPlaced ?? 0)
    ) {
      byKey.set(key, {
        ...entry,
        score: Math.max(entry.score, existing?.score ?? 0),
        blocksPlaced: Math.max(entry.blocksPlaced ?? 0, existing?.blocksPlaced ?? 0),
        source: entry.source ?? existing?.source ?? 'global',
      });
    }
  });

  return Array.from(byKey.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
};
