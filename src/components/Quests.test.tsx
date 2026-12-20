import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateAchievements } from '../utils/achievements';
import Quests from './Quests';

afterEach(() => {
  cleanup();
});

describe('Quests & Lifetime Stats modal', () => {
  it('switches cleanly between Görevler and İstatistikler tabs and renders lifetime stats', () => {
    render(
      <Quests
        lang="tr"
        blocksPlaced={150}
        playerStats={{
          gamesPlayed: 12,
          totalLinesCleared: 84,
          bestCombo: 5,
          allClears: 2,
          totalScore: 34500,
        }}
        onClose={vi.fn()}
      />,
    );

    const questsTab = screen.getByRole('tab', { name: 'Görevler' });
    const statsTab = screen.getByRole('tab', { name: 'İstatistikler' });
    expect(questsTab).toHaveAttribute('aria-selected', 'true');
    expect(statsTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByText('Neon Teması')).toBeInTheDocument();

    fireEvent.click(statsTab);
    expect(statsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Oynanan Oyun')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('84')).toBeInTheDocument();
    expect(screen.getByText('x5')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('shows friendly empty-stats hint when no games have been played yet', () => {
    render(
      <Quests
        lang="en"
        blocksPlaced={0}
        playerStats={{
          gamesPlayed: 0,
          totalLinesCleared: 0,
          bestCombo: 0,
          allClears: 0,
          totalScore: 0,
        }}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Stats' }));
    expect(screen.getByText(/Play your first game/i)).toBeInTheDocument();
  });

  it('switches to Başarımlar tab and renders all 8 achievement badges with unlock counts', () => {
    const achievements = evaluateAchievements({
      gamesPlayed: 1,
      totalLinesCleared: 30,
      bestCombo: 2,
      allClears: 0,
      highScore: 1200,
      bestStreak: 1,
      dailyBestScore: 0,
      blocksPlaced: 150,
    });

    render(
      <Quests
        lang="tr"
        blocksPlaced={150}
        achievements={achievements}
        onClose={vi.fn()}
      />,
    );

    const achTab = screen.getByRole('tab', { name: 'Başarımlar' });
    fireEvent.click(achTab);
    expect(achTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('2 / 8')).toBeInTheDocument();
    expect(screen.getByText('İlk Adım')).toBeInTheDocument();
    expect(screen.getByText('Satır Avcısı')).toBeInTheDocument();
    expect(screen.getByText('Blok Mimarı')).toBeInTheDocument();
    expect(screen.getAllByText('Açıldı')).toHaveLength(2);
  });
});
