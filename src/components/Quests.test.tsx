import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
});
