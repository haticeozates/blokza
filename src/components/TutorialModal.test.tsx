import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TutorialModal } from './TutorialModal';

afterEach(() => {
  cleanup();
});

describe('TutorialModal', () => {
  it('renders .btn-play-huge CTA, clean strong JSX without raw HTML tags, and keyboard hint', () => {
    const onClose = vi.fn();
    const { container } = render(<TutorialModal lang="en" onClose={onClose} />);

    const startBtn = screen.getByRole('button', { name: /LET'S START/i });
    expect(startBtn).toHaveClass('btn-play-huge');
    expect(container.textContent).not.toContain('<b>');
    expect(screen.getByText('COMBO').tagName).toBe('STRONG');
    expect(screen.getByText(/arrow keys to move/i)).toBeInTheDocument();

    fireEvent.click(startBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
