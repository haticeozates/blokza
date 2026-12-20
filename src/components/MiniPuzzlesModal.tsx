import React from 'react';
import { CheckCircle2, Puzzle } from 'lucide-react';
import { t, type Language } from '../utils/i18n';
import {
  MINI_PUZZLES,
  type MiniPuzzle,
  type MiniPuzzleDifficulty,
} from '../utils/miniPuzzles';
import { Modal } from './Modal';

/** Props accepted by `MiniPuzzlesModal`. */
export interface MiniPuzzlesModalProps {
  /** Active UI locale. */
  lang: Language;
  /** Sorted list of completed Mini Puzzle IDs (`1..12`). */
  completedPuzzleIds: readonly number[];
  /** Starts the selected Mini Puzzle by ID. */
  onSelectPuzzle: (id: number) => void;
  /** Closes the modal. */
  onClose: () => void;
}

/**
 * Formats the localized goal summary text for a Mini Puzzle card or HUD pill.
 *
 * @param puzzle - Target Mini Puzzle definition.
 * @param lang - Active UI locale.
 * @returns Human-readable goal description.
 */
const formatMiniPuzzleGoal = (puzzle: MiniPuzzle, lang: Language): string => {
  const copy = t[lang];
  if (puzzle.goalType === 'all_clear') {
    return copy.puzzleGoalAllClear;
  }
  if (puzzle.goalType === 'combo') {
    return copy.puzzleGoalCombo.replace('{n}', String(puzzle.goalTarget));
  }
  return copy.puzzleGoalLines.replace('{n}', String(puzzle.goalTarget));
};

const getDifficultyLabel = (difficulty: MiniPuzzleDifficulty, lang: Language): string => {
  const copy = t[lang];
  if (difficulty === 'easy') return copy.difficultyEasy;
  if (difficulty === 'medium') return copy.difficultyMedium;
  return copy.difficultyHard;
};

/**
 * Lazy-loaded accessible 12-level Mini Puzzle picker dialog showing solved
 * progress (`X / 12`), difficulty tiers, goal summaries, and non-color checkmarks.
 */
const MiniPuzzlesModal: React.FC<MiniPuzzlesModalProps> = ({
  lang,
  completedPuzzleIds,
  onSelectPuzzle,
  onClose,
}) => {
  const copy = t[lang];
  const solvedSet = new Set(completedPuzzleIds);

  return (
    <Modal
      title={
        <>
          <Puzzle size={22} aria-hidden="true" />
          <span>{copy.miniPuzzlesTitle}</span>
        </>
      }
      subtitle={copy.miniPuzzlesSubtitle}
      closeLabel={copy.closeLabel}
      onClose={onClose}
    >
      <p className="modal-note">
        {copy.miniPuzzlesSolved}:{' '}
        <strong>
          {solvedSet.size} / {MINI_PUZZLES.length}
        </strong>
      </p>

      <div className="puzzle-grid">
        {MINI_PUZZLES.map((puzzle) => {
          const isSolved = solvedSet.has(puzzle.id);
          const diffLabel = getDifficultyLabel(puzzle.difficulty, lang);
          const goalText = formatMiniPuzzleGoal(puzzle, lang);

          return (
            <button
              key={puzzle.id}
              type="button"
              className={`puzzle-card ${isSolved ? 'is-solved' : ''}`}
              aria-label={`#${puzzle.id} ${puzzle.title[lang]} — ${diffLabel} — ${goalText}`}
              onClick={() => onSelectPuzzle(puzzle.id)}
            >
              <div className="puzzle-card-top">
                <span className={`puzzle-diff-pill is-${puzzle.difficulty}`}>
                  #{puzzle.id} · {diffLabel}
                </span>
                {isSolved ? (
                  <CheckCircle2 size={16} className="puzzle-solved-icon" aria-hidden="true" />
                ) : null}
              </div>
              <span className="puzzle-card-title">{puzzle.title[lang]}</span>
              <span className="puzzle-card-meta">
                {goalText} · {puzzle.maxMoves} {copy.puzzleMovesLeft}
              </span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
};

export default MiniPuzzlesModal;
