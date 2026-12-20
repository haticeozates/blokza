import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Browser `beforeinstallprompt` event interface emitted on installable PWAs.
 * Standard DOM typings omit this Chromium/WebAppInstall event.
 */
export interface BeforeInstallPromptEvent extends Event {
  /** Supported target install platforms reported by the user agent. */
  readonly platforms?: readonly string[];
  /** Resolves with the user's decision after `prompt()` is invoked. */
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  /** Shows the native browser PWA installation prompt. */
  prompt(): Promise<void>;
}

/**
 * Return shape of {@link usePwaInstall}.
 */
export interface PwaInstallState {
  /** `true` when an install prompt is captured and the app is neither installed nor native Capacitor. */
  canInstall: boolean;
  /** `true` when running in standalone PWA mode or after `appinstalled` / accepted install. */
  isInstalled: boolean;
  /** `true` when the browser reports an offline network state (`navigator.onLine === false`). */
  isOffline: boolean;
  /**
   * Triggers the captured browser install prompt, returning `true` if accepted
   * or `false` if unavailable, dismissed, or rejected.
   */
  promptInstall: () => Promise<boolean>;
}

interface NavigatorWithStandalone extends Navigator {
  readonly standalone?: boolean;
}

interface CapacitorWindowGlobal {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

const STANDALONE_MEDIA_QUERY = '(display-mode: standalone)';

function isBeforeInstallPromptEvent(event: Event): event is BeforeInstallPromptEvent {
  if (!('prompt' in event) || !('userChoice' in event)) {
    return false;
  }
  const candidate = event as Partial<BeforeInstallPromptEvent>;
  return typeof candidate.prompt === 'function' && candidate.userChoice !== undefined;
}

function detectNativeCapacitor(): boolean {
  try {
    const cap = (globalThis as CapacitorWindowGlobal).Capacitor;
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

function detectStandaloneInstalled(): boolean {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia(STANDALONE_MEDIA_QUERY).matches) {
        return true;
      }
    }
    if (typeof navigator !== 'undefined') {
      const nav = navigator as NavigatorWithStandalone;
      if (nav.standalone === true) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function detectOffline(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.onLine === false;
}

/**
 * Manages Progressive Web App installation availability, standalone/native
 * detection, and reactive online/offline network status.
 *
 * Captures the browser's `beforeinstallprompt` event (suppressing it when
 * already installed in standalone mode or running natively under Capacitor),
 * listens for `appinstalled` and `online`/`offline` transitions, and cleans up
 * every registered listener on unmount.
 *
 * @returns Reactive {@link PwaInstallState} with `promptInstall()`.
 */
export function usePwaInstall(): PwaInstallState {
  const [isNative] = useState<boolean>(() => detectNativeCapacitor());
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandaloneInstalled());
  const [isOffline, setIsOffline] = useState<boolean>(() => detectOffline());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const isInstalledRef = useRef<boolean>(isInstalled);

  useEffect(() => {
    isInstalledRef.current = isInstalled;
  }, [isInstalled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (event: Event): void => {
      if (isNative || isInstalledRef.current || !isBeforeInstallPromptEvent(event)) {
        return;
      }
      event.preventDefault();
      deferredPromptRef.current = event;
      setDeferredPrompt(event);
    };

    const handleAppInstalled = (): void => {
      deferredPromptRef.current = null;
      setDeferredPrompt(null);
      isInstalledRef.current = true;
      setIsInstalled(true);
    };

    const handleOnline = (): void => {
      setIsOffline(false);
    };

    const handleOffline = (): void => {
      setIsOffline(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let mediaQueryList: MediaQueryList | null = null;
    const handleDisplayModeChange = (event: MediaQueryListEvent): void => {
      if (event.matches) {
        deferredPromptRef.current = null;
        setDeferredPrompt(null);
        isInstalledRef.current = true;
        setIsInstalled(true);
      }
    };

    if (typeof window.matchMedia === 'function') {
      mediaQueryList = window.matchMedia(STANDALONE_MEDIA_QUERY);
      if (typeof mediaQueryList.addEventListener === 'function') {
        mediaQueryList.addEventListener('change', handleDisplayModeChange);
      }
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (mediaQueryList && typeof mediaQueryList.removeEventListener === 'function') {
        mediaQueryList.removeEventListener('change', handleDisplayModeChange);
      }
    };
  }, [isNative]);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPromptRef.current;
    if (!promptEvent || isNative || isInstalledRef.current) {
      return false;
    }

    deferredPromptRef.current = null;
    setDeferredPrompt(null);

    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        isInstalledRef.current = true;
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [isNative]);

  const canInstall = !isNative && !isInstalled && deferredPrompt !== null;

  return useMemo(
    () => ({
      canInstall,
      isInstalled,
      isOffline,
      promptInstall,
    }),
    [canInstall, isInstalled, isOffline, promptInstall],
  );
}
