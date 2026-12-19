import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Props accepted by the accessible `Modal` dialog component.
 */
export interface ModalProps {
  /** Visible dialog heading rendered inside `.modal-title`. */
  title: React.ReactNode;
  /** Accessible label for the `44×44px` close button. */
  closeLabel: string;
  /** Invoked when the user closes the modal via button, backdrop, or Escape. */
  onClose?: () => void;
  /** When `false`, hides the close button and blocks backdrop/Escape dismissal. */
  dismissible?: boolean;
  /** Optional subtitle rendered below the header. */
  subtitle?: React.ReactNode;
  /** Optional action row rendered inside `.modal-actions`. */
  actions?: React.ReactNode;
  /** Dialog body content. */
  children: React.ReactNode;
}

/**
 * Accessible modal dialog implementing WAI-ARIA `role="dialog"`, `aria-modal`,
 * `aria-labelledby`, keyboard focus trap, `Escape` dismissal, and focus restoration
 * to the previously active element upon closing.
 */
export const Modal: React.FC<ModalProps> = ({
  title,
  closeLabel,
  onClose,
  dismissible = true,
  subtitle,
  actions,
  children,
}) => {
  const titleId = useId();
  const subtitleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialogNode = dialogRef.current;
    if (dialogNode) {
      const focusables = dialogNode.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      const firstFocusable = focusables[0] ?? dialogNode;
      firstFocusable.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible && onCloseRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialogNode) return;
      const focusables = Array.from(
        dialogNode.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusables.length === 0) {
        event.preventDefault();
        dialogNode.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [dismissible]);

  const handleBackdropClick = () => {
    if (dismissible && onClose) {
      onClose();
    }
  };

  return (
    <div className="modal-overlay" onClick={handleBackdropClick}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id={titleId} className="modal-title">
            {title}
          </h2>
          {dismissible && onClose ? (
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label={closeLabel}
            >
              <X size={20} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {subtitle ? (
          <p id={subtitleId} className="modal-subtitle">
            {subtitle}
          </p>
        ) : null}

        <div className="modal-body">{children}</div>

        {actions ? <div className="modal-actions">{actions}</div> : null}
      </div>
    </div>
  );
};

export default Modal;
