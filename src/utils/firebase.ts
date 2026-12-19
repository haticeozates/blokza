import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { LeaderboardEntry, LeaderboardTimestamp } from '../types/leaderboard';
import { mergeLeaderboardEntries, readLocalLeaderboard } from './localLeaderboard';
import { MAX_PLAYER_NAME_LENGTH, normalizeBlocksPlaced, normalizeScore } from './scoreSafety';
import { AUTH_HINT_KEY, safeStorage } from './storage';

export type { LeaderboardEntry } from '../types/leaderboard';

/**
 * Synchronized cloud progression record stored in Firestore at `users/{uid}`.
 * Must satisfy `validUserProgress()` in `firestore.rules`.
 */
export interface CloudUserProgress {
  /** Sanitized player display name (1–18 non-newline chars, non-whitespace). */
  name: string;
  /** Cumulative XP integer in `[0, 10_000_000]`. */
  xp: number;
  /** Cumulative blocks placed integer in `[0, 5_000_000]`. */
  blocksPlaced: number;
}

/**
 * Minimal authenticated user representation exposed to the React layer so
 * UI code never needs to import Firebase Auth types directly.
 */
export interface AuthUserSummary {
  /** Firebase Authentication UID. */
  uid: string;
  /** Optional profile display name from the auth provider. */
  displayName: string | null;
  /** Optional profile email address from the auth provider. */
  email: string | null;
}

interface CapacitorGlobal {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

const MAX_CLOUD_XP = 10_000_000;
const MAX_CLOUD_BLOCKS_PLACED = 5_000_000;
const LEADERBOARD_FETCH_LIMIT = 10;

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyATXV8yeteRePn4NHqHS7dMSv12EGOhA5U',
  authDomain: 'block-blast-hatice.firebaseapp.com',
  projectId: 'block-blast-hatice',
  storageBucket: 'block-blast-hatice.firebasestorage.app',
  messagingSenderId: '788369580868',
  appId: '1:788369580868:web:d2772405c7ca944e476d11',
} as const;

let appPromise: Promise<FirebaseApp> | null = null;
let authPromise: Promise<Auth> | null = null;
let dbPromise: Promise<Firestore> | null = null;

function resolveFirebaseConfig() {
  const env = import.meta.env;
  return {
    apiKey: env.VITE_FIREBASE_API_KEY || DEFAULT_FIREBASE_CONFIG.apiKey,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || DEFAULT_FIREBASE_CONFIG.authDomain,
    projectId: env.VITE_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_CONFIG.projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || DEFAULT_FIREBASE_CONFIG.storageBucket,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || DEFAULT_FIREBASE_CONFIG.messagingSenderId,
    appId: env.VITE_FIREBASE_APP_ID || DEFAULT_FIREBASE_CONFIG.appId,
  };
}

async function getFirebaseApp(): Promise<FirebaseApp> {
  if (!appPromise) {
    appPromise = import('firebase/app').then(({ getApp, getApps, initializeApp }) => {
      const existing = getApps();
      return existing.length > 0 ? getApp() : initializeApp(resolveFirebaseConfig());
    });
  }
  return appPromise;
}

async function getFirebaseAuth(): Promise<Auth> {
  if (!authPromise) {
    authPromise = Promise.all([getFirebaseApp(), import('firebase/auth')]).then(
      ([app, { getAuth }]) => getAuth(app),
    );
  }
  return authPromise;
}

async function getFirebaseDb(): Promise<Firestore> {
  if (!dbPromise) {
    dbPromise = Promise.all([getFirebaseApp(), import('firebase/firestore')]).then(
      ([app, { getFirestore }]) => getFirestore(app),
    );
  }
  return dbPromise;
}

function toAuthUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName ?? null,
    email: user.email ?? null,
  };
}

function sanitizeCloudName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\r\n]+/g, ' ').trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

function clampCloudInt(value: unknown, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.min(max, Math.floor(value));
}

function sanitizeProgressPayload(data: CloudUserProgress): CloudUserProgress {
  return {
    name: sanitizeCloudName(data.name) ?? 'Player',
    xp: clampCloudInt(data.xp, MAX_CLOUD_XP) ?? 0,
    blocksPlaced: clampCloudInt(data.blocksPlaced, MAX_CLOUD_BLOCKS_PLACED) ?? 0,
  };
}

function parseCloudProgress(raw: unknown): CloudUserProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const name = sanitizeCloudName(record.name);
  const xp = clampCloudInt(record.xp, MAX_CLOUD_XP);
  const blocksPlaced = clampCloudInt(record.blocksPlaced, MAX_CLOUD_BLOCKS_PLACED);

  if (name === null && xp === null && blocksPlaced === null) {
    return null;
  }

  return {
    name: name ?? '',
    xp: xp ?? 0,
    blocksPlaced: blocksPlaced ?? 0,
  };
}

function parseTimestamp(value: unknown): LeaderboardTimestamp {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (value && typeof value === 'object' && 'seconds' in value) {
    const seconds = (value as { seconds?: unknown }).seconds;
    if (typeof seconds === 'number' && Number.isFinite(seconds)) {
      return { seconds };
    }
  }
  return null;
}

function parseGlobalLeaderboardDoc(id: string, raw: unknown): LeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const rawScore = typeof record.score === 'number' ? record.score : Number.NaN;
  const score = normalizeScore(rawScore);
  if (score === null) return null;

  const rawBlocks = typeof record.blocksPlaced === 'number' ? record.blocksPlaced : 0;
  return {
    id,
    name: sanitizeCloudName(record.name) ?? 'Anonim',
    score,
    blocksPlaced: normalizeBlocksPlaced(rawBlocks),
    timestamp: parseTimestamp(record.timestamp),
    source: 'global',
  };
}

/**
 * Checks whether a prior Firebase Auth sign-in hint is stored locally.
 * Used to avoid loading Firebase Auth chunks on cold startup for guest players.
 *
 * @returns `true` if the user previously signed in on this device.
 */
export function hasAuthHint(): boolean {
  return safeStorage.getItem(AUTH_HINT_KEY) === '1';
}

/**
 * Detects whether the application is running inside a native Capacitor runtime
 * (Android/iOS WebView) rather than a standard web browser.
 *
 * @returns `true` on native Capacitor platforms, `false` on web.
 */
export function isNativeCapacitor(): boolean {
  try {
    const cap = (globalThis as CapacitorGlobal).Capacitor;
    if (!cap) return false;
    if (typeof cap.isNativePlatform === 'function') {
      return Boolean(cap.isNativePlatform());
    }
    if (typeof cap.getPlatform === 'function') {
      const platform = cap.getPlatform();
      return platform === 'android' || platform === 'ios';
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Lazily loads Firebase Auth and subscribes to authentication state changes.
 * Keeps `AUTH_HINT_KEY` in sync with the active session.
 *
 * @param callback - Invoked whenever the authenticated user changes.
 * @returns Promise resolving to an unsubscribe callback.
 */
export async function subscribeAuth(
  callback: (user: AuthUserSummary | null) => void,
): Promise<() => void> {
  const [auth, { onAuthStateChanged }] = await Promise.all([
    getFirebaseAuth(),
    import('firebase/auth'),
  ]);

  return onAuthStateChanged(auth, (currentUser) => {
    const summary = toAuthUserSummary(currentUser);
    if (summary) {
      safeStorage.setItem(AUTH_HINT_KEY, '1');
    } else {
      safeStorage.removeItem(AUTH_HINT_KEY);
    }
    callback(summary);
  });
}

/**
 * Lazily loads Firebase Auth and triggers Google sign-in via browser popup.
 *
 * @returns Promise resolving to the signed-in user summary.
 * @throws If the popup is blocked, dismissed, or fails authentication.
 */
export async function signInWithGooglePopup(): Promise<AuthUserSummary> {
  const [auth, { GoogleAuthProvider, signInWithPopup }] = await Promise.all([
    getFirebaseAuth(),
    import('firebase/auth'),
  ]);

  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  const summary = toAuthUserSummary(credential.user);
  if (!summary) {
    throw new Error('Authentication did not return a user profile.');
  }

  safeStorage.setItem(AUTH_HINT_KEY, '1');
  return summary;
}

/**
 * Signs out the active Firebase user and clears the local auth hint.
 *
 * @returns Promise resolving when sign-out completes.
 */
export async function signOutUser(): Promise<void> {
  safeStorage.removeItem(AUTH_HINT_KEY);
  const [auth, { signOut }] = await Promise.all([
    getFirebaseAuth(),
    import('firebase/auth'),
  ]);
  await signOut(auth);
}

/**
 * Lazily loads Firestore and fetches the top 10 global archive scores,
 * merging them with local device scores and nearby target rivals.
 * Uses `limit(10)` to satisfy `firestore.rules` query bounds.
 *
 * @returns Merged top-10 leaderboard list sorted descending by score.
 */
export async function getTopScores(): Promise<LeaderboardEntry[]> {
  const localEntries = readLocalLeaderboard(safeStorage);

  try {
    const [db, { collection, getDocs, limit, orderBy, query }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);

    const leaderboardQuery = query(
      collection(db, 'leaderboard'),
      orderBy('score', 'desc'),
      limit(LEADERBOARD_FETCH_LIMIT),
    );
    const snapshot = await getDocs(leaderboardQuery);
    const globalEntries: LeaderboardEntry[] = [];
    for (const docSnap of snapshot.docs) {
      const parsed = parseGlobalLeaderboardDoc(docSnap.id, docSnap.data());
      if (parsed) globalEntries.push(parsed);
    }

    return mergeLeaderboardEntries(globalEntries, localEntries);
  } catch (error: unknown) {
    console.error('Firebase leaderboard fetch error:', error);
    return mergeLeaderboardEntries([], localEntries);
  }
}

/**
 * Lazily loads Firestore and saves sanitized user progress to `users/{userId}`.
 *
 * @param userId - Authenticated Firebase UID.
 * @param data - Player progress payload to persist.
 * @returns `true` if the write succeeded, `false` otherwise.
 */
export async function saveUserProgress(
  userId: string,
  data: CloudUserProgress,
): Promise<boolean> {
  if (!userId) return false;

  try {
    const [db, { doc, setDoc }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);

    const sanitized = sanitizeProgressPayload(data);
    await setDoc(doc(db, 'users', userId), sanitized, { merge: true });
    return true;
  } catch (error: unknown) {
    console.error('Firebase progress save error:', error);
    return false;
  }
}

/**
 * Lazily loads Firestore and fetches sanitized user progress from `users/{userId}`.
 *
 * @param userId - Authenticated Firebase UID.
 * @returns Validated `CloudUserProgress`, or `null` if absent or unreadable.
 */
export async function getUserProgress(userId: string): Promise<CloudUserProgress | null> {
  if (!userId) return null;

  try {
    const [db, { doc, getDoc }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);

    const docSnap = await getDoc(doc(db, 'users', userId));
    if (!docSnap.exists()) return null;
    return parseCloudProgress(docSnap.data());
  } catch (error: unknown) {
    console.error('Firebase progress fetch error:', error);
    return null;
  }
}

/**
 * Lazily loads Firestore and deletes the user's cloud progress document (`users/{userId}`).
 *
 * @param userId - Authenticated Firebase UID.
 * @returns `true` if deletion succeeded, `false` otherwise.
 */
export async function deleteUserProgress(userId: string): Promise<boolean> {
  if (!userId) return false;

  try {
    const [db, { deleteDoc, doc }] = await Promise.all([
      getFirebaseDb(),
      import('firebase/firestore'),
    ]);

    await deleteDoc(doc(db, 'users', userId));
    return true;
  } catch (error: unknown) {
    console.error('Firebase progress delete error:', error);
    return false;
  }
}

/**
 * Deletes the signed-in user's Firestore progress document (best-effort) and then
 * deletes their Firebase Authentication account, clearing the local auth hint.
 *
 * @returns Promise resolving when account deletion completes.
 * @throws If Firebase Auth rejects deletion (e.g., `auth/requires-recent-login`).
 */
export async function deleteCurrentUserAccount(): Promise<void> {
  const [auth, { deleteUser }] = await Promise.all([
    getFirebaseAuth(),
    import('firebase/auth'),
  ]);

  const currentUser = auth.currentUser;
  if (!currentUser) {
    safeStorage.removeItem(AUTH_HINT_KEY);
    return;
  }

  await deleteUserProgress(currentUser.uid);
  await deleteUser(currentUser);
  safeStorage.removeItem(AUTH_HINT_KEY);
}
