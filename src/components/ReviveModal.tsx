import React from 'react';
import { Star } from 'lucide-react';
import { t, type Language } from '../utils/i18n';
import { Modal } from './Modal';

/** Props accepted by `ReviveModal`. */
export interface ReviveModalProps {
  /** Active UI locale. */
  lang: Language;
  /** Remaining countdown seconds (`5..0`). */
  secondsRemaining: number;
  /** `'rotate' | 'trash'` when granting a bonus power-up, or `null` for revive. */
  targetPowerup: 'rotate' | 'trash' | null;
}

/**
 * Non-dismissible 5-second preparation modal displayed while granting a free
 * revive or bonus power-up charge.
 *
 * Note: This 5-second countdown is an intentional ad-SDK integration placeholder
 * (see `ARCHITECTURE.md`); no third-party ad network is currently loaded.
 */
export const ReviveModal: React.FC<ReviveModalProps> = ({
  lang,
  secondsRemaining,
  targetPowerup,
}) => {
  const copy = t[lang];
  const title = targetPowerup ? copy.bonusPreparing : copy.lastChancePreparing;
  const description = targetPowerup ? copy.bonusPowerupDesc : copy.bonusReviveDesc;

  return (
    <Modal
      title={
        <>
          <Star size={22} aria-hidden="true" />
          <span>{title}</span>
        </>
      }
      subtitle={description}
      closeLabel={copy.closeLabel}
      dismissible={false}
    >
      <div className="bonus-countdown" aria-live="polite">
        {secondsRemaining}
        <span>{copy.secondsUnit}</span>
      </div>
    </Modal>
  );
};

export default ReviveModal;
