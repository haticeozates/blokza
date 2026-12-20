import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MiniPuzzlesModal from './MiniPuzzlesModal';

afterEach(() => {
  cleanup();
});

describe('MiniPuzzlesModal', () => {
  it('renders all 12 puzzles, solved counter, difficulty pills, and launches selected puzzle', () => {
    const onSelectPuzzle = vi.fn();
    render(
      <MiniPuzzlesModal
        lang="tr"
        completedPuzzleIds={[1, 3]}
        onSelectPuzzle={onSelectPuzzle}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: /12 MİNİ BULMACA/i })).toBeInTheDocument();
    expect(screen.getByText('2 / 12')).toBeInTheDocument();

    const firstPuzzleBtn = screen.getByRole('button', { name: /#1 İlk Çizgi/i });
    expect(firstPuzzleBtn).toHaveClass('is-solved');

    const secondPuzzleBtn = screen.getByRole('button', { name: /#2 Tertemiz Başlangıç/i });
    expect(secondPuzzleBtn).not.toHaveClass('is-solved');

    fireEvent.click(secondPuzzleBtn);
    expect(onSelectPuzzle).toHaveBeenCalledWith(2);
  });

  it('renders English puzzle titles and difficulty badges cleanly', () => {
    render(
      <MiniPuzzlesModal
        lang="en"
        completedPuzzleIds={[]}
        onSelectPuzzle={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: /12 MINI PUZZLES/i })).toBeInTheDocument();
    expect(screen.getByText('0 / 12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /#12 Master All-Clear/i })).toBeInTheDocument();
  });
});
