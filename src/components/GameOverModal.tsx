import React, { useState } from 'react';
import { Calendar, Home, Play, Share2, Star, Swords, Trophy, Zap } from 'lucide-react';
import type { PlayMode } from '../hooks/useGameplayLoop';
import { formatBlitzShareText, formatDailyShareText } from '../utils/dailyChallenge';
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
  /** Active game mode (`'classic'`, `'daily'`, or `'blitz'`). */
  mode?: PlayMode;
  /** Local date key (`YYYY-MM-DD`) when sharing a Daily Board result. */
  dateKey?: string;
  /** Final run score. */
  score: number;
  /** All-time device high score (or daily best in daily mode). */
  highScore: number;
  /** Best combo multiplier reached during this run. */
  bestCombo?: number;
  /** Total rows and columns cleared during this run. */
  linesCleared?: number;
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
 * Accessible end-of-run dialog displaying mode badge, run score, personal best,
 * combo/line summary, Wordle-style daily result sharing, friend challenge CTA,
 * optional revive, restart, and menu return.
 */
export const GameOverModal: React.FC<GameOverModalProps> = ({
  lang,
  mode = 'classic',
  dateKey = '',
  score,
  highScore,
  bestCombo = 0,
  linesCleared = 0,
  hasRevived,
  challengeTarget,
  onRevive,
  onRestart,
  onShareChallenge,
  onReturnToMenu,
}) => {
  const copy = t[lang];
  const [shareFeedback, setShareFeedback] = useState<'copied' | 'failed' | null>(null);
  const wonChallenge = challengeTarget !== null && score > challengeTarget.score;

  const handleShareRunResult = async () => {
    const text =
      mode === 'blitz'
        ? formatBlitzShareText({
            score,
            bestCombo,
            linesCleared,
            lang,
          })
        : formatDailyShareText({
            dateKey,
            score,
            bestCombo,
            linesCleared,
            lang,
          });
    try {
      await navigator.clipboard.writeText(text);
      setShareFeedback('copied');
    } catch {
      setShareFeedback('failed');
    }
  };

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
      <span className="gameover-mode-pill">
        {mode === 'daily' ? (
          <>
            <Calendar size={14} aria-hidden="true" />
            <span>{copy.modeDaily}</span>
          </>
        ) : mode === 'blitz' ? (
          <>
            <Zap size={14} aria-hidden="true" />
            <span>{copy.modeBlitz}</span>
          </>
        ) : (
          <span>{copy.modeClassic}</span>
        )}
      </span>

      <div className="gameover-stats">
        <div className="gameover-score">
          <span className="score-label">{copy.scoreLabel}</span>
          <span>{score.toLocaleString()}</span>
        </div>
        <div className="gameover-best">
          <span className="score-label">
            {mode === 'daily'
              ? copy.dailyBestLabel
              : mode === 'blitz'
                ? copy.blitzBestLabel
                : copy.bestLabel}
          </span>
          <span>{highScore.toLocaleString()}</span>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-tile">
          <span className="stat-tile-value">x{bestCombo}</span>
          <span className="stat-tile-label">{copy.statsBestCombo}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-value">{linesCleared.toLocaleString()}</span>
          <span className="stat-tile-label">{copy.statsLinesCleared}</span>
        </div>
      </div>

      {mode === 'daily' || mode === 'blitz' ? (
        <div className="modal-body">
          <button
            type="button"
            className="btn-share"
            onClick={() => void handleShareRunResult()}
          >
            <Share2 size={18} aria-hidden="true" />
            <span>{copy.shareResult}</span>
          </button>
          {shareFeedback ? (
            <div
              className={`status-banner ${shareFeedback === 'copied' ? 'status-banner--info' : 'status-banner--error'}`}
              role="status"
            >
              <span>{shareFeedback === 'copied' ? copy.shareCopied : copy.shareFailed}</span>
            </div>
          ) : null}
        </div>
      ) : challengeTarget ? (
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
