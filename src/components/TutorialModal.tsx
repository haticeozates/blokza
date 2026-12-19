import React from 'react';
import { HelpCircle, Play } from 'lucide-react';
import { t, type Language } from '../utils/i18n';
import { Modal } from './Modal';

/** Props accepted by `TutorialModal`. */
export interface TutorialModalProps {
  /** Active UI locale. */
  lang: Language;
  /** Invoked when the player starts or dismisses the tutorial intro. */
  onClose: () => void;
}

/**
 * Interactive how-to-play introduction dialog rendered with clean semantic JSX
 * (no `dangerouslySetInnerHTML`) and keyboard control instructions.
 */
export const TutorialModal: React.FC<TutorialModalProps> = ({ lang, onClose }) => {
  const copy = t[lang];

  return (
    <Modal
      title={
        <>
          <HelpCircle size={22} aria-hidden="true" />
          <span>{copy.howToPlayTitle}</span>
        </>
      }
      closeLabel={copy.closeLabel}
      onClose={onClose}
      actions={
        <button type="button" className="btn-play-huge" onClick={onClose}>
          <Play size={20} fill="currentColor" aria-hidden="true" />
          <span>{copy.howToPlayBtn}</span>
        </button>
      }
    >
      <div className="tutorial-steps">
        <div className="tutorial-step-card">
          <span className="tutorial-step-num" aria-hidden="true">
            1
          </span>
          <span>{copy.howToPlayStep1}</span>
        </div>
        <div className="tutorial-step-card">
          <span className="tutorial-step-num" aria-hidden="true">
            2
          </span>
          <span>{copy.howToPlayStep2}</span>
        </div>
        <div className="tutorial-step-card">
          <span className="tutorial-step-num" aria-hidden="true">
            3
          </span>
          <span>
            {copy.howToPlayStep3Prefix}
            <strong>{copy.howToPlayStep3Highlight}</strong>
            {copy.howToPlayStep3Suffix}
          </span>
        </div>
        <div className="tutorial-step-card">
          <span className="tutorial-step-num" aria-hidden="true">
            4
          </span>
          <span>{copy.howToPlayStep4}</span>
        </div>
      </div>

      <p className="modal-note">{copy.tutorialKeyboardHint}</p>
    </Modal>
  );
};

export default TutorialModal;
