import { afterEach, describe, expect, it } from 'vitest';
import { mulberry32, random, setSeed } from './seededRandom';

describe('seededRandom helpers', () => {
  afterEach(() => {
    setSeed(null);
  });

  it('produces identical sequences for the same mulberry32 seed', () => {
    const genA = mulberry32(123456);
    const genB = mulberry32(123456);
    const seqA = Array.from({ length: 10 }, () => genA());
    const seqB = Array.from({ length: 10 }, () => genB());

    expect(seqA).toEqual(seqB);
    expect(seqA.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it('replays deterministic global sequences after setSeed', () => {
    setSeed(987654321);
    const firstRun = [random(), random(), random(), random()];

    setSeed(987654321);
    const secondRun = [random(), random(), random(), random()];

    expect(secondRun).toEqual(firstRun);
  });

  it('resets back to Math.random when seed is cleared with null', () => {
    setSeed(null);
    const sample = random();
    expect(sample).toBeGreaterThanOrEqual(0);
    expect(sample).toBeLessThan(1);
  });
});
