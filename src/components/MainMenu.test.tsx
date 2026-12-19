import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDailyQuest, getDailyQuestProgress } from '../utils/dailyQuest';
import { getNextReward } from '../utils/rewards';
import { getWeeklyChallenge, getWeeklyChallengeProgress } from '../utils/weeklyChallenge';
import { MainMenu, type MainMenuProps } from './MainMenu';

afterEach(() => {
  cleanup();
});

const buildProps = (overrides: Partial<MainMenuProps> = {}): MainMenuProps => {
  const dailyQuest = getDailyQuest('2026-06-28');
  const weeklyChallenge = getWeeklyChallenge('2026-06-29');

  return {
    lang: 'tr',
    playerName: 'Hatice',
    blocksPlaced: 120,
    levelInfo: { level: 3, title: 'Çaylak', progress: 40, currentLevelXp: 40, xpNeeded: 100 },
    nextReward: getNextReward(120),
    user: null,
    isAuthBusy: false,
    authStatusMessage: null,
    authStatusTone: 'info',
    onDismissAuthStatus: vi.fn(),
    challengeTarget: null,
    dailyQuest,
    dailyProgress: getDailyQuestProgress(dailyQuest, {
      bestScore: 200,
      linesCleared: 1,
      blocksPlaced: 5,
    }),
    dailyRewardClaimed: false,
    onClaimDailyReward: vi.fn(),
    weeklyChallenge,
    weeklyProgress: getWeeklyChallengeProgress(weeklyChallenge, {
      scoreTotal: 1000,
      linesCleared: 4,
      gamesPlayed: 2,
    }),
    weeklyRewardClaimed: false,
    onClaimWeeklyReward: vi.fn(),
    showFirstRunNudge: true,
    onStartPlaying: vi.fn(),
    onStartTutorial: vi.fn(),
    onOpenNameModal: vi.fn(),
    onOpenLeaderboard: vi.fn(),
    onOpenQuests: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenContact: vi.fn(),
    onSignIn: vi.fn(),
    onSignOut: vi.fn(),
    ...overrides,
  };
};

describe('MainMenu', () => {
  it('renders a single h1 BLOKZA hero and dominant PLAY CTA in TR and EN', () => {
    const onStartPlaying = vi.fn();
    const { rerender } = render(<MainMenu {...buildProps({ lang: 'tr', onStartPlaying })} />);

    const heading = screen.getByRole('heading', { level: 1, name: 'BLOKZA' });
    expect(heading).toBeInTheDocument();

    const playBtn = screen.getByRole('button', { name: 'OYNA' });
    expect(playBtn).toHaveClass('btn-play-huge');
    fireEvent.click(playBtn);
    expect(onStartPlaying).toHaveBeenCalledTimes(1);

    // First-run tutorial nudge localized cleanly without TR leak in EN
    expect(screen.getByText(/30 saniyelik öğretici/i)).toBeInTheDocument();

    rerender(<MainMenu {...buildProps({ lang: 'en', onStartPlaying })} />);
    expect(screen.getByRole('button', { name: 'PLAY' })).toBeInTheDocument();
    expect(screen.getByText(/30-second tutorial/i)).toBeInTheDocument();
    expect(screen.queryByText(/İlk kez mi/i)).not.toBeInTheDocument();
  });

  it('uses an accessible Lucide edit button with no raw pencil emoji', () => {
    const onOpenNameModal = vi.fn();
    render(<MainMenu {...buildProps({ lang: 'en', onOpenNameModal })} />);

    const editBtn = screen.getByRole('button', { name: 'Edit player name' });
    expect(editBtn.textContent).not.toContain('✏️');
    fireEvent.click(editBtn);
    expect(onOpenNameModal).toHaveBeenCalledTimes(1);
  });
});
