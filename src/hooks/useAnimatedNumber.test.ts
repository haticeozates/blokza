import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANIMATED_NUMBER_DURATION_MS, useAnimatedNumber } from './useAnimatedNumber';

describe('useAnimatedNumber', () => {
  let rafQueue: Map<number, FrameRequestCallback>;
  let nextFrameId: number;
  let cancelSpy: ReturnType<typeof vi.fn>;
  let originalRaf: typeof window.requestAnimationFrame;
  let originalCancelRaf: typeof window.cancelAnimationFrame;
  let originalMatchMedia: typeof window.matchMedia;

  const mockMatchMedia = (matches: boolean) => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  };

  const flushFrame = (timestamp: number) => {
    const callbacks = Array.from(rafQueue.values());
    rafQueue.clear();
    act(() => {
      for (const cb of callbacks) {
        cb(timestamp);
      }
    });
  };

  beforeEach(() => {
    rafQueue = new Map();
    nextFrameId = 1;
    originalRaf = window.requestAnimationFrame;
    originalCancelRaf = window.cancelAnimationFrame;
    originalMatchMedia = window.matchMedia;

    cancelSpy = vi.fn((id: number) => {
      rafQueue.delete(id);
    });

    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextFrameId++;
      rafQueue.set(id, cb);
      return id;
    });
    window.cancelAnimationFrame = cancelSpy as unknown as typeof window.cancelAnimationFrame;
    mockMatchMedia(false);
  });

  afterEach(() => {
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCancelRaf;
    window.matchMedia = originalMatchMedia;
  });

  it('counts smoothly toward target via requestAnimationFrame ease-out cubic curve', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useAnimatedNumber(target, ANIMATED_NUMBER_DURATION_MS),
      { initialProps: { target: 0 } },
    );

    expect(result.current).toBe(0);

    rerender({ target: 1000 });
    expect(rafQueue.size).toBe(1);

    // Frame 1 establishes startTime = 0 -> value stays 0.
    flushFrame(0);
    expect(result.current).toBe(0);
    expect(rafQueue.size).toBe(1);

    // Halfway through 260ms (130ms): ease-out cubic = 1 - 0.5^3 = 0.875 -> 875.
    flushFrame(130);
    expect(result.current).toBe(875);
    expect(rafQueue.size).toBe(1);

    // End of duration (260ms): snaps cleanly to exact target 1000 and stops scheduling.
    flushFrame(260);
    expect(result.current).toBe(1000);
    expect(rafQueue.size).toBe(0);
  });

  it('jumps immediately when prefers-reduced-motion: reduce is active', () => {
    mockMatchMedia(true);

    const { result, rerender } = renderHook(({ target }) => useAnimatedNumber(target), {
      initialProps: { target: 100 },
    });

    rerender({ target: 950 });
    expect(result.current).toBe(950);
    expect(rafQueue.size).toBe(0);
  });

  it('jumps immediately when requestAnimationFrame is unavailable', () => {
    window.requestAnimationFrame = undefined as unknown as typeof window.requestAnimationFrame;

    const { result, rerender } = renderHook(({ target }) => useAnimatedNumber(target), {
      initialProps: { target: 50 },
    });

    rerender({ target: 420 });
    expect(result.current).toBe(420);
  });

  it('cancels pending animation frame on unmount', () => {
    const { rerender, unmount } = renderHook(({ target }) => useAnimatedNumber(target, 300), {
      initialProps: { target: 0 },
    });

    rerender({ target: 500 });
    expect(rafQueue.size).toBe(1);

    unmount();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(rafQueue.size).toBe(0);
  });
});
