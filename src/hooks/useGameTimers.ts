import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Managed timer and animation-frame API returned by `useGameTimers`.
 */
export interface GameTimersApi {
  /**
   * Schedules a tracked timeout that automatically unregisters when executed
   * and is guaranteed to be cancelled on `clearAllTimeouts()` or unmount.
   */
  scheduleTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  /** Cancels every currently pending timeout registered through this hook. */
  clearAllTimeouts: () => void;
  /**
   * Schedules a tracked `requestAnimationFrame` callback, cancelling any
   * previously queued frame first.
   */
  scheduleFrame: (fn: FrameRequestCallback) => number;
  /** Cancels the currently pending animation frame, if any. */
  cancelFrame: () => void;
}

/**
 * Manages tracked `setTimeout` handles and a single `requestAnimationFrame` slot
 * with automatic cleanup on component unmount to prevent stale closures and leaks.
 *
 * @returns Stable `GameTimersApi` object.
 */
export function useGameTimers(): GameTimersApi {
  const timeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const frameRef = useRef<number | null>(null);

  const clearAllTimeouts = useCallback(() => {
    timeoutsRef.current.forEach((timeoutId) => {
      clearTimeout(timeoutId);
    });
    timeoutsRef.current.clear();
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timeoutsRef.current.delete(id);
      fn();
    }, ms);
    timeoutsRef.current.add(id);
    return id;
  }, []);

  const cancelFrame = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const scheduleFrame = useCallback(
    (fn: FrameRequestCallback) => {
      cancelFrame();
      const id = requestAnimationFrame((timestamp) => {
        frameRef.current = null;
        fn(timestamp);
      });
      frameRef.current = id;
      return id;
    },
    [cancelFrame],
  );

  useEffect(() => {
    return () => {
      clearAllTimeouts();
      cancelFrame();
    };
  }, [clearAllTimeouts, cancelFrame]);

  return useMemo(
    () => ({
      scheduleTimeout,
      clearAllTimeouts,
      scheduleFrame,
      cancelFrame,
    }),
    [scheduleTimeout, clearAllTimeouts, scheduleFrame, cancelFrame],
  );
}
