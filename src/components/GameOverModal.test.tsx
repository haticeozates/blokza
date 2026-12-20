import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameOverModal } from './GameOverModal';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('GameOverModal', () => {
  it('renders Daily Board mode pill and copies formatted Wordle-style result text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <GameOverModal
        lang="tr"
        mode="daily"
        dateKey="2026-12-20"
        score={2450}
        highScore={2450}
        bestCombo={4}
        linesCleared={12}
        hasRevived={false}
        challengeTarget={null}
        onRevive={vi.fn()}
        onRestart={vi.fn()}
        onShareChallenge={vi.fn()}
        onReturnToMenu={vi.fn()}
      />,
    );

    expect(screen.getByText('Günün Tahtası')).toBeInTheDocument();
    expect(screen.getByText('x4')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();

    const shareBtn = screen.getByRole('button', { name: /SONUCU PAYLAŞ/i });
    expect(shareBtn).toHaveClass('btn-share');
    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(screen.getByText('SONUÇ KOPYALANDI!')).toBeInTheDocument();
    });

    const copiedPayload = writeText.mock.calls[0][0] as string;
    expect(copiedPayload).toContain('BLOKZA · Günün Tahtası (2026-12-20)');
    expect(copiedPayload).toContain('Kombo: x4');
    expect(copiedPayload).toContain('🟦🟪🟨🟩');
  });

  it('renders 60s Blitz mode badge, Blitz Best label, and copies Blitz share card', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <GameOverModal
        lang="tr"
        mode="blitz"
        score={1800}
        highScore={2100}
        bestCombo={3}
        linesCleared={7}
        hasRevived={false}
        challengeTarget={null}
        onRevive={vi.fn()}
        onRestart={vi.fn()}
        onShareChallenge={vi.fn()}
        onReturnToMenu={vi.fn()}
      />,
    );

    expect(screen.getByText('60s Hızlı Mod')).toBeInTheDocument();
    expect(screen.getByText('Hızlı Mod Rekoru')).toBeInTheDocument();

    const shareBtn = screen.getByRole('button', { name: /SONUCU PAYLAŞ/i });
    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(screen.getByText('SONUÇ KOPYALANDI!')).toBeInTheDocument();
    });

    const copiedPayload = writeText.mock.calls[0][0] as string;
    expect(copiedPayload).toContain('BLOKZA');
    expect(copiedPayload).toContain('⚡');
    expect(copiedPayload).toContain('x3');
  });
});
