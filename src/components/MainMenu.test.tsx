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
    dailyStreak: { currentStreak: 3, bestStreak: 5, lastPlayedDate: '2026-12-20' },
    dailyBestScore: 2450,
    hasSavedGame: false,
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
    onResumeGame: vi.fn(),
    onStartDailyChallenge: vi.fn(),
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
  it('renders a single h1 BLOKZA hero, streak pill, Daily Board button, and PLAY CTA in TR and EN', () => {
    const onStartPlaying = vi.fn();
    const onStartDailyChallenge = vi.fn();
    const { rerender } = render(
      <MainMenu {...buildProps({ lang: 'tr', onStartPlaying, onStartDailyChallenge })} />,
    );

    const heading = screen.getByRole('heading', { level: 1, name: 'BLOKZA' });
    expect(heading).toBeInTheDocument();
    expect(screen.getByText('3 Gün')).toBeInTheDocument();

    const playBtn = screen.getByRole('button', { name: 'OYNA' });
    expect(playBtn).toHaveClass('btn-play-huge');
    fireEvent.click(playBtn);
    expect(onStartPlaying).toHaveBeenCalledTimes(1);

    const dailyBtn = screen.getByRole('button', { name: /GÜNÜN TAHTASI/i });
    expect(dailyBtn).toHaveClass('btn-daily-challenge');
    fireEvent.click(dailyBtn);
    expect(onStartDailyChallenge).toHaveBeenCalledTimes(1);

    expect(screen.getByText(/30 saniyelik öğretici/i)).toBeInTheDocument();

    rerender(<MainMenu {...buildProps({ lang: 'en', onStartPlaying, onStartDailyChallenge })} />);
    expect(screen.getByText('3 Days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'PLAY' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /DAILY BOARD/i })).toBeInTheDocument();
    expect(screen.getByText(/30-second tutorial/i)).toBeInTheDocument();
    expect(screen.queryByText(/İlk kez mi/i)).not.toBeInTheDocument();
  });

  it('renders the 60s Blitz mode button alongside Daily Board', () => {
    const onStartBlitzMode = vi.fn();
    render(
      <MainMenu
        {...buildProps({
          lang: 'tr',
          blitzBestScore: 1850,
          onStartBlitzMode,
        })}
      />,
    );

    const blitzBtn = screen.getByRole('button', { name: /60s Hızlı Mod/i });
    expect(blitzBtn).toHaveClass('btn-blitz-mode');
    expect(screen.getByText(/Hızlı Mod Rekoru: 1[.,]850/i)).toBeInTheDocument();
    fireEvent.click(blitzBtn);
    expect(onStartBlitzMode).toHaveBeenCalledTimes(1);
  });

  it('shows Resume + New Game row when a saved game exists', () => {
    const onResumeGame = vi.fn();
    const onStartPlaying = vi.fn();
    render(
      <MainMenu
        {...buildProps({ lang: 'tr', hasSavedGame: true, onResumeGame, onStartPlaying })}
      />,
    );

    const resumeBtn = screen.getByRole('button', { name: 'DEVAM ET' });
    const newGameBtn = screen.getByRole('button', { name: 'YENİ OYUN' });
    expect(resumeBtn).toHaveClass('btn-play-huge');

    fireEvent.click(resumeBtn);
    expect(onResumeGame).toHaveBeenCalledTimes(1);
    fireEvent.click(newGameBtn);
    expect(onStartPlaying).toHaveBeenCalledTimes(1);
  });

  it('uses an accessible Lucide edit button with no raw pencil emoji', () => {
    const onOpenNameModal = vi.fn();
    render(<MainMenu {...buildProps({ lang: 'en', onOpenNameModal })} />);

    const editBtn = screen.getByRole('button', { name: 'Edit player name' });
    expect(editBtn.textContent).not.toContain('✏️');
    fireEvent.click(editBtn);
    expect(onOpenNameModal).toHaveBeenCalledTimes(1);
  });

  it('renders the 12 Mini Puzzles mode button and Offline pill when offline', () => {
    const onOpenMiniPuzzles = vi.fn();
    render(
      <MainMenu
        {...buildProps({
          lang: 'tr',
          isOffline: true,
          completedPuzzlesCount: 4,
          totalPuzzlesCount: 12,
          onStartBlitzMode: vi.fn(),
          onOpenMiniPuzzles,
        })}
      />,
    );

    expect(screen.getByText('Çevrimdışı')).toBeInTheDocument();
    const puzzleBtn = screen.getByRole('button', { name: /12 Bulmaca/i });
    expect(puzzleBtn).toHaveClass('btn-puzzle-mode');
    expect(screen.getByText(/Çözülen: 4\/12/i)).toBeInTheDocument();
    fireEvent.click(puzzleBtn);
    expect(onOpenMiniPuzzles).toHaveBeenCalledTimes(1);
  });
});
