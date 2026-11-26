import { describe, expect, it } from 'vitest';
import { shouldShowTutorialNudge } from './onboarding';

describe('onboarding helpers', () => {
  it('shows the tutorial nudge only before the player has learned the game', () => {
    expect(shouldShowTutorialNudge({ tutorialSeen: false, gamesStarted: 0 })).toBe(true);
    expect(shouldShowTutorialNudge({ tutorialSeen: true, gamesStarted: 0 })).toBe(false);
    expect(shouldShowTutorialNudge({ tutorialSeen: false, gamesStarted: 2 })).toBe(false);
  });
});
