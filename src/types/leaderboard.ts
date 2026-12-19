/**
 * Origin of a leaderboard entry shown in the UI.
 * - `'global'`: Read-only entry fetched from the Firestore global archive.
 * - `'local'`: Score recorded on the current device in local storage.
 * - `'rival'`: Generated target rival entry scaled to the player's top score.
 */
export type LeaderboardSource = 'global' | 'local' | 'rival';

/**
 * Serializable timestamp representation for a leaderboard entry.
 * Accepts either epoch milliseconds or a Firestore Timestamp-like object.
 */
export type LeaderboardTimestamp = number | { seconds: number } | null;

/**
 * Normalized leaderboard row shared across local storage, rival generation,
 * Firestore reads, and UI rendering.
 */
export interface LeaderboardEntry {
  /** Optional unique document or entry identifier. */
  id?: string;
  /** Sanitized player display name (1–18 characters). */
  name: string;
  /** Recorded non-negative integer game score. */
  score: number;
  /** Optional cumulative blocks placed by the player (used for badges). */
  blocksPlaced?: number;
  /** Optional creation timestamp (epoch ms or Firestore Timestamp-like). */
  timestamp?: LeaderboardTimestamp;
  /** Origin category used for labeling and merge precedence. */
  source?: LeaderboardSource;
}
