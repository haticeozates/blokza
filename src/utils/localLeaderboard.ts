import type { LeaderboardEntry } from './firebase';
import { normalizeBlocksPlaced, normalizePlayerName, normalizeScore } from './scoreSafety';

export const LOCAL_LEADERBOARD_KEY = 'bb_local_leaderboard';

type LeaderboardStorage = Pick<Storage, 'getItem' | 'setItem'>;

const RIVAL_NAMES = ['Deniz', 'Ece', 'Mira', 'Atlas', 'Lina', 'Aras'];
const RIVAL_SCORE_STEPS = [0.94, 0.78, 0.63, 0.5, 0.39, 0.28];

const sanitizeEntry = (entry: Partial<LeaderboardEntry>): LeaderboardEntry | null => {
  const score = typeof entry.score === 'number' ? normalizeScore(entry.score) : null;
  if (score === null) return null;

  return {
    id: typeof entry.id === 'string' ? entry.id : undefined,
    name: normalizePlayerName(entry.name),
    score,
    blocksPlaced: normalizeBlocksPlaced(entry.blocksPlaced || 0),
    timestamp: entry.timestamp,
    source: entry.source === 'global' || entry.source === 'rival' ? entry.source : 'local',
  };
};

export const getRivalLeaderboardEntries = (baseScore = 0): LeaderboardEntry[] => {
  const target = Math.max(1800, Math.floor(baseScore || 0));

  return RIVAL_NAMES.map((name, index) => {
    const score = Math.max(420, Math.round((target * RIVAL_SCORE_STEPS[index] + (index + 1) * 135) / 5) * 5);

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

export const readLocalLeaderboard = (storage: LeaderboardStorage): LeaderboardEntry[] => {
  try {
    const parsed = JSON.parse(storage.getItem(LOCAL_LEADERBOARD_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(item => sanitizeEntry(item))
      .filter((item): item is LeaderboardEntry => item !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [];
  }
};

export const saveLocalLeaderboardEntry = (
  storage: LeaderboardStorage,
  name: string,
  score: number,
  blocksPlaced = 0,
) => {
  const normalizedScore = normalizeScore(score);
  if (normalizedScore === null) return readLocalLeaderboard(storage);

  const normalizedName = normalizePlayerName(name);
  const normalizedBlocksPlaced = normalizeBlocksPlaced(blocksPlaced);
  const current = readLocalLeaderboard(storage);
  const existing = current.find(entry => entry.name === normalizedName);
  const withoutExisting = current.filter(entry => entry.name !== normalizedName);

  const nextEntry: LeaderboardEntry = {
    id: normalizedName,
    name: normalizedName,
    score: Math.max(existing?.score || 0, normalizedScore),
    blocksPlaced: Math.max(existing?.blocksPlaced || 0, normalizedBlocksPlaced),
    timestamp: Date.now(),
    source: 'local',
  };

  const entries = [nextEntry, ...withoutExisting]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  storage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(entries));
  return entries;
};

export const mergeLeaderboardEntries = (
  globalEntries: LeaderboardEntry[],
  localEntries: LeaderboardEntry[],
) => {
  const byKey = new Map<string, LeaderboardEntry>();
  const strongestScore = Math.max(0, ...globalEntries.map(entry => entry.score), ...localEntries.map(entry => entry.score));
  const rivalEntries = getRivalLeaderboardEntries(strongestScore);

  [...globalEntries, ...localEntries, ...rivalEntries].forEach((entry, index) => {
    const key = entry.name || entry.id || `entry-${index}`;
    const existing = byKey.get(key);
    if (!existing || entry.score > existing.score || (entry.blocksPlaced || 0) > (existing.blocksPlaced || 0)) {
      byKey.set(key, {
        ...entry,
        score: Math.max(entry.score, existing?.score || 0),
        blocksPlaced: Math.max(entry.blocksPlaced || 0, existing?.blocksPlaced || 0),
        source: entry.source || existing?.source || 'global',
      });
    }
  });

  return Array.from(byKey.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
};
