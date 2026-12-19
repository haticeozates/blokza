import '@testing-library/jest-dom/vitest';
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

afterEach(() => {
  cleanup();
});

const ModalHarness: React.FC<{ onCloseSpy?: () => void }> = ({ onCloseSpy }) => {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Dialog
      </button>
      {open ? (
        <Modal
          title="Settings Dialog"
          closeLabel="Close"
          onClose={() => {
            setOpen(false);
            onCloseSpy?.();
          }}
        >
          <button type="button">Inner Action</button>
        </Modal>
      ) : null}
    </div>
  );
};

describe('Modal accessibility', () => {
  it('sets role="dialog", aria-modal, and aria-labelledby and closes on Escape', () => {
    const onCloseSpy = vi.fn();
    render(<ModalHarness onCloseSpy={onCloseSpy} />);

    const trigger = screen.getByRole('button', { name: 'Open Dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Settings Dialog' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby');

    // Focus moved inside modal
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Escape closes dialog and restores focus to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes when the 44px close button is clicked', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Info" closeLabel="Close dialog" onClose={onClose}>
        <p>Body</p>
      </Modal>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
