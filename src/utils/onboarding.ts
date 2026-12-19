/** Minimal onboarding counters used to decide whether to display the first-run nudge. */
export type OnboardingState = {
  /** Whether the player has previously opened the interactive tutorial. */
  tutorialSeen: boolean;
  /** Total number of gameplay sessions started on this device. */
  gamesStarted: number;
};

/**
 * Determines whether the first-run tutorial prompt should be shown on the main menu.
 *
 * @param state - Current onboarding flags.
 * @returns `true` only when the tutorial has not been seen and no game has started yet.
 */
export const shouldShowTutorialNudge = ({ tutorialSeen, gamesStarted }: OnboardingState): boolean => {
  const safeGames = Number.isFinite(gamesStarted) ? Math.max(0, gamesStarted) : 0;
  return !tutorialSeen && safeGames < 1;
};
