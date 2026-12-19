import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteCurrentUserAccount,
  deleteUserProgress,
  getUserProgress,
  hasAuthHint,
  isNativeCapacitor,
  saveUserProgress,
  signInWithGooglePopup,
  signOutUser,
  subscribeAuth,
  type AuthUserSummary,
  type CloudUserProgress,
} from '../utils/firebase';
import { t, type Language } from '../utils/i18n';

const CLOUD_SAVE_DEBOUNCE_MS = 2_500;
const GUEST_NAME_PATTERN = /^User-[A-Z0-9]{6}$/;

/** Tone applied to auth or account status banners. */
export type AuthStatusTone = 'info' | 'error';

/** Parameters supplied to `useCloudAuth`. */
export interface UseCloudAuthOptions {
  /** Active UI language used to localize error and status messages. */
  lang: Language;
  /** Current local player display name. */
  playerName: string;
  /** Current local cumulative XP. */
  xp: number;
  /** Current local cumulative placed blocks. */
  blocksPlaced: number;
  /** Callback invoked when reconciled cloud progress should be applied locally. */
  onCloudProgressLoaded: (reconciled: CloudUserProgress) => void;
  /** Optional screen-reader announcement callback. */
  onAnnounce?: (message: string) => void;
}

/** Public API returned by `useCloudAuth`. */
export interface CloudAuthState {
  /** Currently authenticated Firebase user summary, or `null` for guest sessions. */
  user: AuthUserSummary | null;
  /** Whether an auth or account-deletion network operation is in progress. */
  isAuthBusy: boolean;
  /** Current user-facing auth/account status banner message, if any. */
  statusMessage: string | null;
  /** Visual tone for `statusMessage`. */
  statusTone: AuthStatusTone;
  /** Clears the current status banner message. */
  clearStatus: () => void;
  /** Initiates Google sign-in (or surfaces native platform guidance on Capacitor). */
  signIn: () => Promise<void>;
  /** Signs out the current user and clears local auth hint. */
  signOut: () => Promise<void>;
  /** Permanently deletes the current user's cloud progress and Firebase Auth account. */
  deleteAccountData: () => Promise<boolean>;
}

function getAuthErrorMessage(error: unknown, lang: Language): string {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return t[lang].authPopupClosed;
  }
  if (code === 'auth/popup-blocked') {
    return t[lang].authPopupBlocked;
  }
  return t[lang].authError;
}

/**
 * Manages lazy Firebase Authentication and cloud progress synchronization.
 *
 * - Guest sessions never load Firebase Auth or Firestore on startup (`hasAuthHint()`).
 * - Prevents cloud overwrite races by blocking writes until `getUserProgress()` finishes
 *   and reconciling via `Math.max(cloud, local)` for `xp` and `blocksPlaced`.
 * - Debounces writes by 2.5s and flushes pending saves on `visibilitychange`/`pagehide`.
 *
 * @param options - Local progress state and reconciliation callbacks.
 * @returns Reactive `CloudAuthState`.
 */
export function useCloudAuth({
  lang,
  playerName,
  xp,
  blocksPlaced,
  onCloudProgressLoaded,
  onAnnounce,
}: UseCloudAuthOptions): CloudAuthState {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<AuthStatusTone>('info');

  const isMountedRef = useRef(true);
  const activeUidRef = useRef<string | null>(null);
  const hasLoadedCloudProgressRef = useRef(false);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<CloudUserProgress | null>(null);

  const latestLocalRef = useRef<CloudUserProgress>({ name: playerName, xp, blocksPlaced });
  latestLocalRef.current = { name: playerName, xp, blocksPlaced };

  const onCloudProgressLoadedRef = useRef(onCloudProgressLoaded);
  onCloudProgressLoadedRef.current = onCloudProgressLoaded;

  const onAnnounceRef = useRef(onAnnounce);
  onAnnounceRef.current = onAnnounce;

  const setBanner = useCallback((message: string, tone: AuthStatusTone) => {
    setStatusMessage(message);
    setStatusTone(tone);
    onAnnounceRef.current?.(message);
  }, []);

  const clearStatus = useCallback(() => {
    setStatusMessage(null);
  }, []);

  const flushPendingSave = useCallback(() => {
    if (saveTimeoutRef.current !== null) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    const uid = activeUidRef.current;
    const payload = pendingPayloadRef.current;
    if (!uid || !payload || !hasLoadedCloudProgressRef.current) return;

    pendingPayloadRef.current = null;
    void saveUserProgress(uid, payload);
  }, []);

  const hydrateCloudProgress = useCallback(async (uid: string) => {
    hasLoadedCloudProgressRef.current = false;
    const cloud = await getUserProgress(uid);
    if (!isMountedRef.current || activeUidRef.current !== uid) return;

    const local = latestLocalRef.current;
    if (cloud) {
      const preferredName =
        cloud.name && (GUEST_NAME_PATTERN.test(local.name) || !local.name.trim())
          ? cloud.name
          : local.name || cloud.name;

      const reconciled: CloudUserProgress = {
        name: preferredName,
        xp: Math.max(cloud.xp, local.xp),
        blocksPlaced: Math.max(cloud.blocksPlaced, local.blocksPlaced),
      };
      onCloudProgressLoadedRef.current(reconciled);
    }

    hasLoadedCloudProgressRef.current = true;
  }, []);

  const ensureAuthSubscription = useCallback(async () => {
    if (unsubscribeRef.current) return;
    try {
      const unsubscribe = await subscribeAuth((currentUser) => {
        if (!isMountedRef.current) return;
        const nextUid = currentUser?.uid ?? null;
        const prevUid = activeUidRef.current;
        activeUidRef.current = nextUid;
        setUser(currentUser);

        if (!nextUid) {
          hasLoadedCloudProgressRef.current = false;
          pendingPayloadRef.current = null;
          if (saveTimeoutRef.current !== null) {
            clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
          }
          return;
        }

        if (nextUid !== prevUid) {
          void hydrateCloudProgress(nextUid);
        }
      });

      if (!isMountedRef.current) {
        unsubscribe();
        return;
      }
      unsubscribeRef.current = unsubscribe;
    } catch {
      // Offline or blocked auth SDK load leaves player in local-first guest mode.
    }
  }, [hydrateCloudProgress]);

  useEffect(() => {
    isMountedRef.current = true;
    if (hasAuthHint()) {
      void ensureAuthSubscription();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };

    const handlePageHide = () => {
      flushPendingSave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      isMountedRef.current = false;
      flushPendingSave();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [ensureAuthSubscription, flushPendingSave]);

  useEffect(() => {
    if (!user || !hasLoadedCloudProgressRef.current) return;

    pendingPayloadRef.current = { name: playerName, xp, blocksPlaced };
    if (saveTimeoutRef.current !== null) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(() => {
      flushPendingSave();
    }, CLOUD_SAVE_DEBOUNCE_MS);
  }, [user, playerName, xp, blocksPlaced, flushPendingSave]);

  const signIn = useCallback(async () => {
    if (isNativeCapacitor()) {
      setBanner(t[lang].authNativeNote, 'info');
      return;
    }

    setIsAuthBusy(true);
    setStatusMessage(null);
    try {
      await ensureAuthSubscription();
      const signedInUser = await signInWithGooglePopup();
      if (!isMountedRef.current) return;

      if (activeUidRef.current !== signedInUser.uid) {
        activeUidRef.current = signedInUser.uid;
        setUser(signedInUser);
        await hydrateCloudProgress(signedInUser.uid);
      }
    } catch (error: unknown) {
      if (!isMountedRef.current) return;
      setBanner(getAuthErrorMessage(error, lang), 'error');
    } finally {
      if (isMountedRef.current) {
        setIsAuthBusy(false);
      }
    }
  }, [ensureAuthSubscription, hydrateCloudProgress, lang, setBanner]);

  const signOut = useCallback(async () => {
    setIsAuthBusy(true);
    flushPendingSave();
    try {
      await signOutUser();
      if (!isMountedRef.current) return;
      activeUidRef.current = null;
      hasLoadedCloudProgressRef.current = false;
      pendingPayloadRef.current = null;
      setUser(null);
      setStatusMessage(null);
    } catch {
      if (!isMountedRef.current) return;
      setBanner(t[lang].authError, 'error');
    } finally {
      if (isMountedRef.current) {
        setIsAuthBusy(false);
      }
    }
  }, [flushPendingSave, lang, setBanner]);

  const deleteAccountData = useCallback(async (): Promise<boolean> => {
    const uid = activeUidRef.current ?? user?.uid ?? null;
    if (!uid) return false;

    setIsAuthBusy(true);
    if (saveTimeoutRef.current !== null) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    pendingPayloadRef.current = null;
    hasLoadedCloudProgressRef.current = false;

    try {
      await deleteUserProgress(uid);
      await deleteCurrentUserAccount();
      if (!isMountedRef.current) return true;

      activeUidRef.current = null;
      setUser(null);
      setBanner(t[lang].deleteAccountSuccess, 'info');
      return true;
    } catch {
      if (!isMountedRef.current) return false;
      hasLoadedCloudProgressRef.current = true;
      setBanner(t[lang].deleteAccountError, 'error');
      return false;
    } finally {
      if (isMountedRef.current) {
        setIsAuthBusy(false);
      }
    }
  }, [lang, setBanner, user]);

  return {
    user,
    isAuthBusy,
    statusMessage,
    statusTone,
    clearStatus,
    signIn,
    signOut,
    deleteAccountData,
  };
}
