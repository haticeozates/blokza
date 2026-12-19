import React from 'react';
import { Home, Play, Share2, Star, Swords, Trophy } from 'lucide-react';
import { t, type Language } from '../utils/i18n';
import { Modal } from './Modal';

/** Challenge target metadata for head-to-head challenge runs. */
export interface ChallengeTarget {
  /** Shared deterministic seed used for the challenge run. */
  seed: number;
  /** Target score to beat. */
  score: number;
}

/** Props accepted by `GameOverModal`. */
export interface GameOverModalProps {
  /** Active UI locale. */
  lang: Language;
  /** Final run score. */
  score: number;
  /** All-time device high score. */
  highScore: number;
  /** Whether the player already used their free revive in this run. */
  hasRevived: boolean;
  /** Optional active friend challenge target. */
  challengeTarget: ChallengeTarget | null;
  /** Triggers the 5-second revive bonus flow. */
  onRevive: () => void;
  /** Starts a fresh run. */
  onRestart: () => void;
  /** Copies a shareable challenge URL to the clipboard. */
  onShareChallenge: () => void;
  /** Returns to the main menu. */
  onReturnToMenu: () => void;
}

/**
 * Accessible end-of-run dialog displaying run score, personal best, challenge
 * outcome or share action, optional revive CTA, restart, and menu return.
 */
export const GameOverModal: React.FC<GameOverModalProps> = ({
  lang,
  score,
  highScore,
  hasRevived,
  challengeTarget,
  onRevive,
  onRestart,
  onShareChallenge,
  onReturnToMenu,
}) => {
  const copy = t[lang];
  const wonChallenge = challengeTarget !== null && score > challengeTarget.score;

  return (
    <Modal
      title={
        <>
          <Trophy size={22} aria-hidden="true" />
          <span>{copy.gameOver}</span>
        </>
      }
      closeLabel={copy.closeLabel}
      dismissible={false}
    >
      <div className="gameover-stats">
        <div className="gameover-score">
          <span className="score-label">{copy.scoreLabel}</span>
          <span>{score.toLocaleString()}</span>
        </div>
        <div className="gameover-best">
          <span className="score-label">{copy.bestLabel}</span>
          <span>{highScore.toLocaleString()}</span>
        </div>
      </div>

      {challengeTarget ? (
        <div
          className={`status-banner ${wonChallenge ? 'status-banner--info' : 'status-banner--error'}`}
          role="status"
        >
          <span>
            <Swords size={16} aria-hidden="true" />{' '}
            {wonChallenge ? copy.challengeWon : copy.challengeLost} ({copy.targetScore}:{' '}
            {challengeTarget.score.toLocaleString()})
          </span>
        </div>
      ) : (
        <div className="modal-body">
          <button type="button" className="btn-secondary" onClick={onShareChallenge}>
            <Share2 size={18} aria-hidden="true" />
            <span>{copy.challengeFriend}</span>
          </button>
          <p className="modal-note">{copy.challengeFriendHint}</p>
        </div>
      )}

      <div className="game-over-buttons">
        {!hasRevived ? (
          <button type="button" className="btn-bonus" onClick={onRevive}>
            <Star size={18} aria-hidden="true" />
            <span>{copy.freeLastChance}</span>
          </button>
        ) : null}

        <button type="button" className="btn-primary" onClick={onRestart}>
          <Play size={18} fill="currentColor" aria-hidden="true" />
          <span>{copy.playAgain}</span>
        </button>

        <button type="button" className="btn-secondary" onClick={onReturnToMenu}>
          <Home size={18} aria-hidden="true" />
          <span>{copy.returnLabel}</span>
        </button>
      </div>
    </Modal>
  );
};

export default GameOverModal;
