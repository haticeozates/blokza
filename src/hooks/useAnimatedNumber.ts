import { useEffect, useRef, useState } from 'react';

/** Default count-up animation duration in milliseconds. */
export const ANIMATED_NUMBER_DURATION_MS = 260;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Smoothly animates an integer value toward `target` over `durationMs` (default
 * `260ms`) using an ease-out cubic `requestAnimationFrame` curve.
 *
 * Jumps immediately to `target` when `prefers-reduced-motion: reduce` is active
 * or when `requestAnimationFrame` is unavailable.
 *
 * @param target - Desired numeric value to display.
 * @param durationMs - Animation duration in milliseconds (defaults to `260`).
 * @returns Animated integer value suitable for direct UI rendering.
 */
export function useAnimatedNumber(
  target: number,
  durationMs: number = ANIMATED_NUMBER_DURATION_MS,
): number {
  const safeTarget = Number.isFinite(target) ? Math.round(target) : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const currentRef = useRef<number>(safeTarget);

  useEffect(() => {
    const startValue = currentRef.current;
    if (startValue === safeTarget) return;

    if (
      durationMs <= 0 ||
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function' ||
      typeof cancelAnimationFrame !== 'function'
    ) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    let frameId: number | null = null;
    let startTime: number | null = null;
    const delta = safeTarget - startValue;

    const tick = (timestamp: number) => {
      if (startTime === null) {
        startTime = timestamp;
      }
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = progress >= 1 ? safeTarget : Math.round(startValue + delta * eased);

      if (nextValue !== currentRef.current) {
        currentRef.current = nextValue;
        setDisplayValue(nextValue);
      }

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        frameId = null;
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [safeTarget, durationMs]);

  return displayValue;
}
