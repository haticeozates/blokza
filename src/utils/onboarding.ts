export type OnboardingState = {
  tutorialSeen: boolean;
  gamesStarted: number;
};

export const shouldShowTutorialNudge = ({ tutorialSeen, gamesStarted }: OnboardingState): boolean => {
  return !tutorialSeen && gamesStarted < 1;
};
