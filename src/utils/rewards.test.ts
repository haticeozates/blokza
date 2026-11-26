import { describe, expect, it } from 'vitest';
import { getNextReward, getPlayerBadge, getPlayerBadgeLabel } from './rewards';

describe('reward helpers', () => {
  it('unlocks no badge before 500 placed blocks', () => {
    expect(getPlayerBadge(499)).toBeNull();
  });

  it('unlocks the silver star badge at 500 placed blocks', () => {
    expect(getPlayerBadge(500)).toBe('silver-star');
    expect(getPlayerBadgeLabel('silver-star', 'tr')).toBe('Gümüş Yıldız');
  });

  it('upgrades to the gold crown badge at 2000 placed blocks', () => {
    expect(getPlayerBadge(2000)).toBe('gold-crown');
    expect(getPlayerBadgeLabel('gold-crown', 'en')).toBe('Gold Crown');
  });

  it('shows the next badge target', () => {
    expect(getNextReward(120)).toMatchObject({
      target: 500,
      remaining: 380,
      percent: 24,
    });
    expect(getNextReward(1200)?.label.tr).toBe('Altın Taç');
    expect(getNextReward(2000)).toBeNull();
  });
});
