import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { t, type Language } from '../utils/i18n';
import { MAX_PLAYER_NAME_LENGTH, validatePlayerName, type PlayerNameErrorKey } from '../utils/scoreSafety';
import { Modal } from './Modal';

/** Props accepted by `NameModal`. */
export interface NameModalProps {
  /** Active UI locale. */
  lang: Language;
  /** Current player display name used to prefill the input. */
  initialName: string;
  /** Invoked with the validated display name when saved. */
  onSave: (validatedName: string) => void;
  /** Invoked when the dialog is cancelled or closed. */
  onClose: () => void;
}

/**
 * Accessible dialog for editing the player's leaderboard display name with
 * explicit label binding and localized inline validation feedback.
 */
export const NameModal: React.FC<NameModalProps> = ({ lang, initialName, onSave, onClose }) => {
  const copy = t[lang];
  const [draft, setDraft] = useState(initialName);
  const [errorKey, setErrorKey] = useState<PlayerNameErrorKey | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validatePlayerName(draft);
    if (!result.valid) {
      setErrorKey(result.errorKey);
      return;
    }
    setErrorKey(null);
    onSave(result.value);
  };

  return (
    <Modal
      title={
        <>
          <Pencil size={20} aria-hidden="true" />
          <span>{copy.nameLabel}</span>
        </>
      }
      subtitle={copy.nameModalDesc}
      closeLabel={copy.closeLabel}
      onClose={onClose}
    >
      <form className="modal-body" onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="player-name-input" className="form-label">
            {copy.nameLabel}
          </label>
          <input
            id="player-name-input"
            type="text"
            className="form-input"
            value={draft}
            maxLength={MAX_PLAYER_NAME_LENGTH}
            placeholder={copy.namePlaceholder}
            aria-invalid={errorKey !== null}
            aria-describedby={errorKey ? 'player-name-error' : undefined}
            onChange={(event) => {
              setDraft(event.target.value);
              if (errorKey) setErrorKey(null);
            }}
          />
          {errorKey ? (
            <p id="player-name-error" className="form-error" role="alert">
              {copy[errorKey]}
            </p>
          ) : null}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {copy.cancel}
          </button>
          <button type="submit" className="btn-primary">
            {copy.save}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default NameModal;
