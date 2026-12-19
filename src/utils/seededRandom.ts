/**
 * Creates a deterministic 32-bit PRNG using the Mulberry32 algorithm.
 *
 * @param a - Initial 32-bit integer seed.
 * @returns Generator function returning pseudo-random floats in `[0, 1)`.
 */
export function mulberry32(a: number): () => number {
  let state = a;
  return function nextRandom(): number {
    let t = (state += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let randomFn: () => number = Math.random;

/**
 * Sets or resets the module-wide random number generator used for piece spawning.
 * Pass `null` to restore native `Math.random`.
 *
 * @param seed - Deterministic numeric seed, or `null` for unseeded randomness.
 */
export function setSeed(seed: number | null): void {
  if (seed === null) {
    randomFn = Math.random;
  } else {
    randomFn = mulberry32(seed);
  }
}

/**
 * Returns the next pseudo-random float in `[0, 1)` from the active generator.
 *
 * @returns Float in `[0, 1)`.
 */
export function random(): number {
  return randomFn();
}
