import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePwaInstall, type BeforeInstallPromptEvent } from './usePwaInstall';

interface MockMatchMediaOptions {
  matches?: boolean;
}

function createMockMatchMedia({ matches = false }: MockMatchMediaOptions = {}) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql = {
    matches,
    media: '(display-mode: standalone)',
    onchange: null,
    addEventListener: vi.fn((type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (type === 'change') listeners.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (type === 'change') listeners.delete(listener);
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;

  const triggerChange = (nextMatches: boolean) => {
    Object.defineProperty(mql, 'matches', { value: nextMatches, configurable: true });
    listeners.forEach((listener) => {
      listener({ matches: nextMatches, media: mql.media } as MediaQueryListEvent);
    });
  };

  const matchMediaMock = vi.fn().mockReturnValue(mql);
  Object.defineProperty(window, 'matchMedia', {
    value: matchMediaMock,
    configurable: true,
    writable: true,
  });

  return { mql, listeners, triggerChange, matchMediaMock };
}

function createInstallPromptEvent(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as BeforeInstallPromptEvent;
  const promptMock = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(event, 'prompt', { value: promptMock, configurable: true });
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
    configurable: true,
  });
  Object.defineProperty(event, 'platforms', { value: ['web'], configurable: true });
  return { event, promptMock };
}

function setNavigatorOnLine(onLine: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    value: onLine,
    configurable: true,
  });
}

function setNavigatorStandalone(standalone: boolean | undefined) {
  Object.defineProperty(window.navigator, 'standalone', {
    value: standalone,
    configurable: true,
  });
}

function setCapacitorNative(isNative: boolean | undefined) {
  const g = globalThis as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (isNative === undefined) {
    delete g.Capacitor;
  } else {
    g.Capacitor = { isNativePlatform: () => isNative };
  }
}

describe('usePwaInstall', () => {
  beforeEach(() => {
    createMockMatchMedia({ matches: false });
    setNavigatorOnLine(true);
    setNavigatorStandalone(undefined);
    setCapacitorNative(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setCapacitorNative(undefined);
    setNavigatorStandalone(undefined);
    setNavigatorOnLine(true);
  });

  it('starts with canInstall=false, isInstalled=false, isOffline=false on standard online web', () => {
    const { result } = renderHook(() => usePwaInstall());

    expect(result.current.canInstall).toBe(false);
    expect(result.current.isInstalled).toBe(false);
    expect(result.current.isOffline).toBe(false);
  });

  it('captures beforeinstallprompt, prevents default, and resolves true when accepted', async () => {
    const { result } = renderHook(() => usePwaInstall());
    const { event, promptMock } = createInstallPromptEvent('accepted');

    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(result.current.canInstall).toBe(true);
    expect(result.current.isInstalled).toBe(false);

    let accepted = false;
    await act(async () => {
      accepted = await result.current.promptInstall();
    });

    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(accepted).toBe(true);
    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it('resolves false and clears deferred prompt when user dismisses installation', async () => {
    const { result } = renderHook(() => usePwaInstall());
    const { event, promptMock } = createInstallPromptEvent('dismissed');

    act(() => {
      window.dispatchEvent(event);
    });
    expect(result.current.canInstall).toBe(true);

    let accepted = true;
    await act(async () => {
      accepted = await result.current.promptInstall();
    });

    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(accepted).toBe(false);
    expect(result.current.isInstalled).toBe(false);
    expect(result.current.canInstall).toBe(false);

    // Calling promptInstall again without a new event safely returns false
    let secondAttempt = true;
    await act(async () => {
      secondAttempt = await result.current.promptInstall();
    });
    expect(secondAttempt).toBe(false);
  });

  it('marks app as installed and clears canInstall on appinstalled event', () => {
    const { result } = renderHook(() => usePwaInstall());
    const { event } = createInstallPromptEvent('accepted');

    act(() => {
      window.dispatchEvent(event);
    });
    expect(result.current.canInstall).toBe(true);

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it('detects standalone mode via matchMedia and suppresses install prompt', () => {
    createMockMatchMedia({ matches: true });
    const { result } = renderHook(() => usePwaInstall());

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);

    const { event } = createInstallPromptEvent('accepted');
    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(false);
    expect(result.current.canInstall).toBe(false);
  });

  it('detects iOS navigator.standalone === true as installed', () => {
    setNavigatorStandalone(true);
    const { result } = renderHook(() => usePwaInstall());

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it('suppresses install prompt when running on native Capacitor platform', () => {
    setCapacitorNative(true);
    const { result } = renderHook(() => usePwaInstall());
    const { event } = createInstallPromptEvent('accepted');

    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(false);
    expect(result.current.canInstall).toBe(false);
  });

  it('tracks initial offline state and reacts to online/offline window events', () => {
    setNavigatorOnLine(false);
    const { result } = renderHook(() => usePwaInstall());

    expect(result.current.isOffline).toBe(true);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current.isOffline).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current.isOffline).toBe(true);
  });

  it('updates isInstalled when display-mode media query changes to standalone', () => {
    const { triggerChange } = createMockMatchMedia({ matches: false });
    const { result } = renderHook(() => usePwaInstall());
    const { event } = createInstallPromptEvent('accepted');

    act(() => {
      window.dispatchEvent(event);
    });
    expect(result.current.canInstall).toBe(true);

    act(() => {
      triggerChange(true);
    });
    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it('cleans up all window and matchMedia listeners on unmount', () => {
    const { mql, listeners } = createMockMatchMedia({ matches: false });
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() => usePwaInstall());

    const addedEvents = addSpy.mock.calls.map(([type]) => type);
    expect(addedEvents).toEqual(
      expect.arrayContaining(['beforeinstallprompt', 'appinstalled', 'online', 'offline']),
    );
    expect(listeners.size).toBe(1);

    unmount();

    const removedEvents = removeSpy.mock.calls.map(([type]) => type);
    expect(removedEvents).toEqual(
      expect.arrayContaining(['beforeinstallprompt', 'appinstalled', 'online', 'offline']),
    );
    expect(mql.removeEventListener).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);

    // Subsequent beforeinstallprompt after unmount should not be prevented
    const { event } = createInstallPromptEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
